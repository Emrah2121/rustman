use std::collections::HashMap;
use std::sync::Mutex;

use tauri::State;
use tokio::sync::oneshot;

use crate::db::{history, Db, SettingsState};
use crate::http::{self, HttpClients, HttpRequestSpec, HttpResponseData};
use crate::{AppError, AppResult};

/// Shared HTTP state: pooled clients and cancel handles of in-flight requests.
#[derive(Default)]
pub struct HttpState {
    clients: HttpClients,
    in_flight: Mutex<HashMap<String, oneshot::Sender<()>>>,
}

impl HttpState {
    fn in_flight(&self) -> std::sync::MutexGuard<'_, HashMap<String, oneshot::Sender<()>>> {
        // A poisoned lock only means another request panicked; the map is still usable.
        self.in_flight.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Executes an HTTP request. `request_id` is chosen by the frontend so the
/// request can be cancelled with [`cancel_request`].
#[tauri::command]
pub async fn send_request(
    state: State<'_, HttpState>,
    db: State<'_, Db>,
    settings: State<'_, SettingsState>,
    request_id: String,
    request: HttpRequestSpec,
) -> AppResult<HttpResponseData> {
    if request_id.is_empty() || request_id.len() > 64 {
        return Err(AppError::InvalidInput("invalid request id".into()));
    }
    let (cancel_tx, cancel_rx) = oneshot::channel();
    state.in_flight().insert(request_id.clone(), cancel_tx);

    // Dropping the execute future aborts the underlying connection.
    let result = tokio::select! {
        result = http::execute(&state.clients, &request) => result,
        _ = cancel_rx => Err(AppError::Cancelled),
    };

    state.in_flight().remove(&request_id);

    if settings.get().history_enabled && !matches!(result, Err(AppError::Cancelled)) {
        let outcome = match &result {
            Ok(r) => history::Outcome {
                status: Some(r.status),
                duration_ms: Some(r.timing.total_ms),
                error: None,
            },
            Err(e) => history::Outcome {
                status: None,
                duration_ms: None,
                error: Some(e.kind()),
            },
        };
        // History is best effort: a failed write must not hide the response.
        let _ = history::add(&db.0, &request, outcome).await;
    }
    result
}

/// Cancels an in-flight request. Returns `false` if it already finished.
#[tauri::command]
pub fn cancel_request(state: State<'_, HttpState>, request_id: String) -> bool {
    match state.in_flight().remove(&request_id) {
        Some(tx) => tx.send(()).is_ok(),
        None => false,
    }
}
