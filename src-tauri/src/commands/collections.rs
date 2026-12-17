use tauri::State;

use crate::db::collections::{
    self as repo, Collection, CollectionTree, Folder, SaveRequestInput, SavedRequest,
};
use crate::db::Db;
use crate::secrets::Secrets;
use crate::vault;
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
pub async fn delete_collection(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<()> {
    let ids = repo::request_ids_in_collection(&db.0, &id).await?;
    repo::delete_collection(&db.0, &id).await?;
    ids.iter()
        .for_each(|r| vault::delete_request_secrets(&secrets, r));
    Ok(())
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
pub async fn delete_folder(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<()> {
    let ids = repo::request_ids_in_folder(&db.0, &id).await?;
    repo::delete_folder(&db.0, &id).await?;
    ids.iter()
        .for_each(|r| vault::delete_request_secrets(&secrets, r));
    Ok(())
}

#[tauri::command]
pub async fn get_request(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<SavedRequest> {
    let mut saved = repo::get_request(&db.0, &id).await?;
    vault::fill_request_secrets(&secrets, &saved.id, &mut saved.data);
    Ok(saved)
}

/// Saves a request. Auth secrets go to the OS credential store; the database
/// only receives the request with those fields blank.
#[tauri::command]
pub async fn save_request(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    input: SaveRequestInput,
) -> AppResult<SavedRequest> {
    input.data.validate()?;
    let full = input.data.clone();
    if let Some(id) = &input.id {
        // Make sure the request exists before touching the store.
        repo::get_request(&db.0, id).await?;
        vault::store_request_secrets(&secrets, id, &full)?;
    }
    let is_new = input.id.is_none();
    let blank = SaveRequestInput {
        data: vault::without_request_secrets(&input.data),
        ..input
    };
    let mut saved = repo::save_request(&db.0, blank).await?;
    if is_new {
        if let Err(e) = vault::store_request_secrets(&secrets, &saved.id, &full) {
            let _ = repo::delete_request(&db.0, &saved.id).await;
            return Err(e);
        }
    }
    saved.data = full;
    Ok(saved)
}

#[tauri::command]
pub async fn rename_request(db: State<'_, Db>, id: String, name: String) -> AppResult<()> {
    repo::rename_request(&db.0, &id, &name).await
}

#[tauri::command]
pub async fn duplicate_request(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<SavedRequest> {
    let mut copy = repo::duplicate_request(&db.0, &id).await?;
    vault::copy_request_secrets(&secrets, &id, &copy.id)?;
    vault::fill_request_secrets(&secrets, &copy.id, &mut copy.data);
    Ok(copy)
}

#[tauri::command]
pub async fn move_request(
    db: State<'_, Db>,
    id: String,
    collection_id: String,
    folder_id: Option<String>,
    before_id: Option<String>,
) -> AppResult<()> {
    repo::move_request(
        &db.0,
        &id,
        &collection_id,
        folder_id.as_deref(),
        before_id.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn delete_request(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<()> {
    repo::delete_request(&db.0, &id).await?;
    vault::delete_request_secrets(&secrets, &id);
    Ok(())
}

/// Imports a parsed collection. Secrets in requests go to the credential store.
#[tauri::command]
pub async fn import_collection(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    collection: repo::ImportCollection,
) -> AppResult<Collection> {
    let (created, requests) =
        repo::import_collection(&db.0, &collection, vault::without_request_secrets).await?;
    for (id, data) in &requests {
        if let Err(e) = vault::store_request_secrets(&secrets, id, data) {
            // Do not leave a collection whose credentials silently went missing.
            let _ = repo::delete_collection(&db.0, &created.id).await;
            requests
                .iter()
                .for_each(|(rid, _)| vault::delete_request_secrets(&secrets, rid));
            return Err(e);
        }
    }
    Ok(created)
}
