//! Request history. Secrets are removed before anything is written.

use serde::Serialize;
use sqlx::{FromRow, SqlitePool};

use super::now_ms;
use crate::http::{Auth, HttpRequestSpec};
use crate::{AppError, AppResult};

/// Oldest entries beyond this count are removed automatically.
pub const MAX_ENTRIES: i64 = 5_000;

#[derive(Debug, Clone, Serialize, PartialEq, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: i64,
    pub method: String,
    pub url: String,
    pub status: Option<i64>,
    pub duration_ms: Option<f64>,
    pub error: Option<String>,
    pub created_at: i64,
}

/// Outcome of an executed request, for the history list.
pub struct Outcome<'a> {
    pub status: Option<u16>,
    pub duration_ms: Option<f64>,
    pub error: Option<&'a str>,
}

fn is_sensitive_header(name: &str) -> bool {
    let n = name.trim().to_ascii_lowercase();
    matches!(
        n.as_str(),
        "authorization" | "proxy-authorization" | "cookie"
    ) || [
        "token", "secret", "password", "api-key", "apikey", "api_key",
    ]
    .iter()
    .any(|s| n.contains(s))
}

/// Copy of a request with credentials blanked out.
pub fn redact(spec: &HttpRequestSpec) -> HttpRequestSpec {
    let mut spec = spec.clone();
    spec.auth = match spec.auth {
        Auth::Basic { username, .. } => Auth::Basic {
            username,
            password: String::new(),
        },
        Auth::Bearer { .. } => Auth::Bearer {
            token: String::new(),
        },
        Auth::ApiKey { key, add_to, .. } => Auth::ApiKey {
            key,
            value: String::new(),
            add_to,
        },
        Auth::None => Auth::None,
    };
    for header in &mut spec.headers {
        if is_sensitive_header(&header.key) {
            header.value.clear();
        }
    }
    spec
}

pub async fn add(
    pool: &SqlitePool,
    spec: &HttpRequestSpec,
    outcome: Outcome<'_>,
) -> AppResult<i64> {
    let request = serde_json::to_string(&redact(spec))
        .map_err(|e| AppError::Database(format!("could not encode history entry: {e}")))?;
    let id = sqlx::query(
        "INSERT INTO request_history (method, url, status, duration_ms, error, request, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(spec.method.trim().to_ascii_uppercase())
    .bind(spec.url.trim())
    .bind(outcome.status.map(i64::from))
    .bind(outcome.duration_ms)
    .bind(outcome.error)
    .bind(request)
    .bind(now_ms())
    .execute(pool)
    .await?
    .last_insert_rowid();
    sqlx::query("DELETE FROM request_history WHERE id <= ?")
        .bind(id - MAX_ENTRIES)
        .execute(pool)
        .await?;
    Ok(id)
}

/// Newest first. Pass the last `id` of the previous page as `before` to page.
pub async fn list(
    pool: &SqlitePool,
    before: Option<i64>,
    limit: i64,
) -> AppResult<Vec<HistoryEntry>> {
    let limit = limit.clamp(1, 500);
    let entries = sqlx::query_as(
        "SELECT id, method, url, status, duration_ms, error, created_at FROM request_history
         WHERE id < ? ORDER BY id DESC LIMIT ?",
    )
    .bind(before.unwrap_or(i64::MAX))
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(entries)
}

pub async fn get_request(pool: &SqlitePool, id: i64) -> AppResult<HttpRequestSpec> {
    let row: Option<(String,)> = sqlx::query_as("SELECT request FROM request_history WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?;
    let (json,) = row.ok_or_else(|| AppError::NotFound("history entry no longer exists".into()))?;
    serde_json::from_str(&json)
        .map_err(|e| AppError::Database(format!("history entry is corrupt: {e}")))
}

pub async fn delete(pool: &SqlitePool, id: i64) -> AppResult<()> {
    sqlx::query("DELETE FROM request_history WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn clear(pool: &SqlitePool) -> AppResult<()> {
    sqlx::query("DELETE FROM request_history")
        .execute(pool)
        .await?;
    Ok(())
}
