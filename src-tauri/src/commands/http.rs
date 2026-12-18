use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;

use tauri::{AppHandle, Runtime, State};
use tokio::sync::oneshot;

use crate::db::{environments, history, Db, SettingsState};
use crate::http::variables::{resolve_request, Variables};
use crate::http::{self, HttpClients, HttpRequestSpec, HttpResponseData};
use crate::secrets::Secrets;
use crate::{vault, AppError, AppResult};

/// Recent response bodies kept so they can be saved to a file. Bounded by
/// total size; the oldest are dropped first.
const KEPT_BODIES_BYTES: usize = 64 * 1024 * 1024;

#[derive(Default)]
struct KeptBodies {
    items: VecDeque<(String, Vec<u8>)>,
    bytes: usize,
}

impl KeptBodies {
    fn insert(&mut self, id: String, body: Vec<u8>) {
        if body.len() > KEPT_BODIES_BYTES {
            return;
        }
        self.bytes += body.len();
        self.items.push_back((id, body));
        while self.bytes > KEPT_BODIES_BYTES {
            match self.items.pop_front() {
                Some((_, old)) => self.bytes -= old.len(),
                None => break,
            }
        }
    }

    fn get(&self, id: &str) -> Option<&[u8]> {
        self.items
            .iter()
            .find(|(i, _)| i == id)
            .map(|(_, b)| b.as_slice())
    }
}

/// Shared HTTP state: pooled clients, cancel handles of in-flight requests and
/// recent response bodies.
#[derive(Default)]
pub struct HttpState {
    clients: HttpClients,
    in_flight: Mutex<HashMap<String, oneshot::Sender<()>>>,
    bodies: Mutex<KeptBodies>,
}

impl HttpState {
    fn in_flight(&self) -> std::sync::MutexGuard<'_, HashMap<String, oneshot::Sender<()>>> {
        // A poisoned lock only means another request panicked; the map is still usable.
        self.in_flight.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn bodies(&self) -> std::sync::MutexGuard<'_, KeptBodies> {
        self.bodies.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Variables of the active environment (empty when none is selected).
async fn active_variables(
    db: &Db,
    secrets: &Secrets,
    settings: &SettingsState,
) -> AppResult<(Variables, Option<String>)> {
    let Some(id) = settings.get().active_environment_id else {
        return Ok((Variables::new(), None));
    };
    match environments::get(&db.0, &id).await {
        Ok(env) => Ok((
            vault::load_variables(&db.0, secrets, &id).await?,
            Some(env.name),
        )),
        // The environment was removed elsewhere: behave as if none is selected.
        Err(AppError::NotFound(_)) => Ok((Variables::new(), None)),
        Err(e) => Err(e),
    }
}

/// Executes an HTTP request. `request_id` is chosen by the frontend so the
/// request can be cancelled with [`cancel_request`].
#[tauri::command]
pub async fn send_request(
    state: State<'_, HttpState>,
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    settings: State<'_, SettingsState>,
    request_id: String,
    request: HttpRequestSpec,
) -> AppResult<HttpResponseData> {
    if request_id.is_empty() || request_id.len() > 64 {
        return Err(AppError::InvalidInput("invalid request id".into()));
    }
    let (vars, env_name) = active_variables(&db, &secrets, &settings).await?;
    // History keeps the request as written ({{variables}} unresolved), so
    // environment secrets never reach the database.
    let resolved = resolve_request(&request, &vars, env_name.as_deref())?;

    let (cancel_tx, cancel_rx) = oneshot::channel();
    state.in_flight().insert(request_id.clone(), cancel_tx);

    // Dropping the execute future aborts the underlying connection.
    let result = tokio::select! {
        result = http::execute_with_body(&state.clients, &resolved) => result,
        _ = cancel_rx => Err(AppError::Cancelled),
    };

    state.in_flight().remove(&request_id);

    let result = result.map(|(mut data, body)| {
        data.id = crate::db::new_id();
        state.bodies().insert(data.id.clone(), body);
        data
    });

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

/// Opens the system file picker and returns the chosen path, if any.
#[tauri::command]
pub async fn pick_file<R: Runtime>(app: AppHandle<R>) -> AppResult<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = oneshot::channel();
    app.dialog().file().pick_file(move |path| {
        let _ = tx.send(path);
    });
    let path = rx.await.ok().flatten();
    Ok(path
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned()))
}

/// Asks where to save a response body and writes it there. The path comes
/// from the system dialog, never from the page. Returns the saved path, or
/// `None` if the dialog was cancelled.
#[tauri::command]
pub async fn save_response<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, HttpState>,
    response_id: String,
    file_name: String,
) -> AppResult<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    if state.bodies().get(&response_id).is_none() {
        return Err(AppError::NotFound(
            "This response is no longer in memory. Send the request again to save it.".into(),
        ));
    }
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(sanitize_file_name(&file_name))
        .save_file(move |path| {
            let _ = tx.send(path);
        });
    let Some(path) = rx.await.ok().flatten().and_then(|p| p.into_path().ok()) else {
        return Ok(None);
    };
    let body = state
        .bodies()
        .get(&response_id)
        .map(<[u8]>::to_vec)
        .ok_or_else(|| AppError::NotFound("The response is no longer in memory.".into()))?;
    tokio::fs::write(&path, body).await?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Largest text the page may ask to save (an exported collection).
const MAX_EXPORT_BYTES: usize = 100 * 1024 * 1024;

/// Asks where to save a text file the app produced (an exported collection)
/// and writes it there. As with responses, the path comes from the system
/// dialog, never from the page. Returns the saved path, or `None` if the
/// dialog was cancelled.
#[tauri::command]
pub async fn save_text_file<R: Runtime>(
    app: AppHandle<R>,
    file_name: String,
    contents: String,
) -> AppResult<Option<String>> {
    use tauri_plugin_dialog::DialogExt;
    if contents.len() > MAX_EXPORT_BYTES {
        return Err(AppError::InvalidInput(
            "The file is too large to save.".into(),
        ));
    }
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .set_file_name(sanitize_file_name(&file_name))
        .add_filter("JSON", &["json"])
        .save_file(move |path| {
            let _ = tx.send(path);
        });
    let Some(path) = rx.await.ok().flatten().and_then(|p| p.into_path().ok()) else {
        return Ok(None);
    };
    tokio::fs::write(&path, contents).await?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Keeps a suggested file name to safe characters.
fn sanitize_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || "._- ".contains(c) {
                c
            } else {
                '_'
            }
        })
        .take(120)
        .collect();
    let cleaned = cleaned.trim_matches(|c| c == '.' || c == ' ');
    if cleaned.is_empty() {
        "response".into()
    } else {
        cleaned.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kept_bodies_evict_oldest_by_size() {
        let mut kept = KeptBodies::default();
        let half = KEPT_BODIES_BYTES / 2;
        kept.insert("a".into(), vec![0; half]);
        kept.insert("b".into(), vec![0; half]);
        assert!(kept.get("a").is_some());
        kept.insert("c".into(), vec![0; 10]);
        assert!(kept.get("a").is_none());
        assert!(kept.get("b").is_some() && kept.get("c").is_some());
        assert!(kept.bytes <= KEPT_BODIES_BYTES);
        kept.insert("huge".into(), vec![0; KEPT_BODIES_BYTES + 1]);
        assert!(kept.get("huge").is_none());
    }

    #[test]
    fn sanitizes_file_names() {
        assert_eq!(sanitize_file_name("users.json"), "users.json");
        assert_eq!(sanitize_file_name("../../etc/passwd"), "_.._etc_passwd");
        assert_eq!(sanitize_file_name("..."), "response");
        assert_eq!(sanitize_file_name("a:b?c"), "a_b_c");
    }
}
