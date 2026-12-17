use tauri::State;

use crate::db::history::{self, HistoryEntry};
use crate::db::Db;
use crate::http::HttpRequestSpec;
use crate::AppResult;

#[tauri::command]
pub async fn list_history(
    db: State<'_, Db>,
    before: Option<i64>,
    limit: Option<i64>,
) -> AppResult<Vec<HistoryEntry>> {
    history::list(&db.0, before, limit.unwrap_or(100)).await
}

#[tauri::command]
pub async fn get_history_request(db: State<'_, Db>, id: i64) -> AppResult<HttpRequestSpec> {
    history::get_request(&db.0, id).await
}

#[tauri::command]
pub async fn delete_history_entry(db: State<'_, Db>, id: i64) -> AppResult<()> {
    history::delete(&db.0, id).await
}

#[tauri::command]
pub async fn clear_history(db: State<'_, Db>) -> AppResult<()> {
    history::clear(&db.0).await
}
