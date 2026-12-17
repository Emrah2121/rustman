use tauri::State;

use crate::db::collections::{
    self as repo, Collection, CollectionTree, Folder, SaveRequestInput, SavedRequest,
};
use crate::db::Db;
use crate::AppResult;

#[tauri::command]
pub async fn list_collections(db: State<'_, Db>) -> AppResult<Vec<CollectionTree>> {
    repo::list_tree(&db.0).await
}

#[tauri::command]
pub async fn create_collection(db: State<'_, Db>, name: String) -> AppResult<Collection> {
    repo::create_collection(&db.0, &name).await
}

#[tauri::command]
pub async fn rename_collection(db: State<'_, Db>, id: String, name: String) -> AppResult<()> {
    repo::rename_collection(&db.0, &id, &name).await
}

#[tauri::command]
pub async fn delete_collection(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::delete_collection(&db.0, &id).await
}

#[tauri::command]
pub async fn create_folder(
    db: State<'_, Db>,
    collection_id: String,
    parent_id: Option<String>,
    name: String,
) -> AppResult<Folder> {
    repo::create_folder(&db.0, &collection_id, parent_id.as_deref(), &name).await
}

#[tauri::command]
pub async fn rename_folder(db: State<'_, Db>, id: String, name: String) -> AppResult<()> {
    repo::rename_folder(&db.0, &id, &name).await
}

#[tauri::command]
pub async fn delete_folder(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::delete_folder(&db.0, &id).await
}

#[tauri::command]
pub async fn get_request(db: State<'_, Db>, id: String) -> AppResult<SavedRequest> {
    repo::get_request(&db.0, &id).await
}

#[tauri::command]
pub async fn save_request(db: State<'_, Db>, input: SaveRequestInput) -> AppResult<SavedRequest> {
    repo::save_request(&db.0, input).await
}

#[tauri::command]
pub async fn rename_request(db: State<'_, Db>, id: String, name: String) -> AppResult<()> {
    repo::rename_request(&db.0, &id, &name).await
}

#[tauri::command]
pub async fn duplicate_request(db: State<'_, Db>, id: String) -> AppResult<SavedRequest> {
    repo::duplicate_request(&db.0, &id).await
}

#[tauri::command]
pub async fn move_request(
    db: State<'_, Db>,
    id: String,
    collection_id: String,
    folder_id: Option<String>,
) -> AppResult<()> {
    repo::move_request(&db.0, &id, &collection_id, folder_id.as_deref()).await
}

#[tauri::command]
pub async fn delete_request(db: State<'_, Db>, id: String) -> AppResult<()> {
    repo::delete_request(&db.0, &id).await
}
