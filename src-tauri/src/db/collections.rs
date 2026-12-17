//! Collections, folders and saved requests.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};

use super::models::{clean_method, clean_name, RequestData};
use super::{new_id, now_ms};
use crate::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, PartialEq, Eq, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Collection {
    pub id: String,
    pub name: String,
    pub description: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub id: String,
    pub collection_id: String,
    pub parent_id: Option<String>,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct RequestSummary {
    pub id: String,
    pub collection_id: String,
    pub folder_id: Option<String>,
    pub name: String,
    pub method: String,
    pub url: String,
}

/// A collection with all of its folders and request summaries. The frontend
/// assembles the hierarchy from the flat lists.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CollectionTree {
    #[serde(flatten)]
    pub collection: Collection,
    pub folders: Vec<Folder>,
    pub requests: Vec<RequestSummary>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SavedRequest {
    pub id: String,
    pub collection_id: String,
    pub folder_id: Option<String>,
    pub name: String,
    pub method: String,
    pub url: String,
    pub data: RequestData,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveRequestInput {
    /// `None` creates a new request; `Some` updates an existing one.
    pub id: Option<String>,
    pub collection_id: String,
    pub folder_id: Option<String>,
    pub name: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub data: RequestData,
}

#[derive(FromRow)]
struct RequestRow {
    id: String,
    collection_id: String,
    folder_id: Option<String>,
    name: String,
    method: String,
    url: String,
    data: String,
    updated_at: i64,
}

impl TryFrom<RequestRow> for SavedRequest {
    type Error = AppError;
    fn try_from(row: RequestRow) -> AppResult<Self> {
        Ok(SavedRequest {
            data: serde_json::from_str(&row.data).map_err(|e| {
                AppError::Database(format!("stored request {} is corrupt: {e}", row.id))
            })?,
            id: row.id,
            collection_id: row.collection_id,
            folder_id: row.folder_id,
            name: row.name,
            method: row.method,
            url: row.url,
            updated_at: row.updated_at,
        })
    }
}

pub(crate) fn not_found(what: &str) -> AppError {
    AppError::NotFound(format!("{what} no longer exists"))
}

pub(crate) fn expect_changed(result: sqlx::sqlite::SqliteQueryResult, what: &str) -> AppResult<()> {
    if result.rows_affected() == 0 {
        Err(not_found(what))
    } else {
        Ok(())
    }
}

// ---------------------------------------------------------------- tree

pub async fn list_tree(pool: &SqlitePool) -> AppResult<Vec<CollectionTree>> {
    let collections: Vec<Collection> = sqlx::query_as(
        "SELECT id, name, description, created_at, updated_at FROM collections
         ORDER BY name COLLATE NOCASE, created_at",
    )
    .fetch_all(pool)
    .await?;
    let folders: Vec<Folder> = sqlx::query_as(
        "SELECT id, collection_id, parent_id, name FROM folders ORDER BY created_at, id",
    )
    .fetch_all(pool)
    .await?;
    let requests: Vec<RequestSummary> = sqlx::query_as(
        "SELECT id, collection_id, folder_id, name, method, url FROM requests
         ORDER BY sort_order, created_at, id",
    )
    .fetch_all(pool)
    .await?;

    let mut trees: Vec<CollectionTree> = collections
        .into_iter()
        .map(|collection| CollectionTree {
            collection,
            folders: Vec::new(),
            requests: Vec::new(),
        })
        .collect();
    let index: HashMap<String, usize> = trees
        .iter()
        .enumerate()
        .map(|(i, t)| (t.collection.id.clone(), i))
        .collect();
    for f in folders {
        if let Some(&i) = index.get(&f.collection_id) {
            trees[i].folders.push(f);
        }
    }
    for r in requests {
        if let Some(&i) = index.get(&r.collection_id) {
            trees[i].requests.push(r);
        }
    }
    Ok(trees)
}

// ---------------------------------------------------------------- collections

pub async fn create_collection(pool: &SqlitePool, name: &str) -> AppResult<Collection> {
    let name = clean_name(name)?;
    let now = now_ms();
    let collection = Collection {
        id: new_id(),
        name,
        description: String::new(),
        created_at: now,
        updated_at: now,
    };
    sqlx::query(
        "INSERT INTO collections (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&collection.id)
    .bind(&collection.name)
    .bind(&collection.description)
    .bind(now)
    .bind(now)
    .execute(pool)
    .await?;
    Ok(collection)
}

pub async fn rename_collection(pool: &SqlitePool, id: &str, name: &str) -> AppResult<()> {
    let name = clean_name(name)?;
    let r = sqlx::query("UPDATE collections SET name = ?, updated_at = ? WHERE id = ?")
        .bind(name)
        .bind(now_ms())
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The collection")
}

/// Deletes a collection with all of its folders and requests (cascade).
pub async fn delete_collection(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let r = sqlx::query("DELETE FROM collections WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The collection")
}

// ---------------------------------------------------------------- folders

/// Checks that `folder_id` exists inside `collection_id`.
async fn ensure_folder_in(
    pool: &SqlitePool,
    collection_id: &str,
    folder_id: &str,
) -> AppResult<()> {
    let found: Option<(String,)> =
        sqlx::query_as("SELECT id FROM folders WHERE id = ? AND collection_id = ?")
            .bind(folder_id)
            .bind(collection_id)
            .fetch_optional(pool)
            .await?;
    found.map(|_| ()).ok_or_else(|| not_found("The folder"))
}

async fn ensure_collection(pool: &SqlitePool, collection_id: &str) -> AppResult<()> {
    let found: Option<(String,)> = sqlx::query_as("SELECT id FROM collections WHERE id = ?")
        .bind(collection_id)
        .fetch_optional(pool)
        .await?;
    found.map(|_| ()).ok_or_else(|| not_found("The collection"))
}

pub async fn create_folder(
    pool: &SqlitePool,
    collection_id: &str,
    parent_id: Option<&str>,
    name: &str,
) -> AppResult<Folder> {
    let name = clean_name(name)?;
    ensure_collection(pool, collection_id).await?;
    if let Some(parent) = parent_id {
        ensure_folder_in(pool, collection_id, parent).await?;
    }
    let now = now_ms();
    let folder = Folder {
        id: new_id(),
        collection_id: collection_id.to_string(),
        parent_id: parent_id.map(str::to_string),
        name,
    };
    sqlx::query(
        "INSERT INTO folders (id, collection_id, parent_id, name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&folder.id)
    .bind(&folder.collection_id)
    .bind(&folder.parent_id)
    .bind(&folder.name)
    .bind(now)
    .bind(now)
    .execute(pool)
    .await?;
    Ok(folder)
}

pub async fn rename_folder(pool: &SqlitePool, id: &str, name: &str) -> AppResult<()> {
    let name = clean_name(name)?;
    let r = sqlx::query("UPDATE folders SET name = ?, updated_at = ? WHERE id = ?")
        .bind(name)
        .bind(now_ms())
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The folder")
}

/// Deletes a folder with its sub-folders and requests (cascade).
pub async fn delete_folder(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let r = sqlx::query("DELETE FROM folders WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The folder")
}

// ---------------------------------------------------------------- requests

pub async fn get_request(pool: &SqlitePool, id: &str) -> AppResult<SavedRequest> {
    let row: Option<RequestRow> = sqlx::query_as(
        "SELECT id, collection_id, folder_id, name, method, url, data, updated_at
         FROM requests WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    row.ok_or_else(|| not_found("The request"))?.try_into()
}

/// Creates or updates a saved request. Updating never moves the request;
/// use [`move_request`] for that.
pub async fn save_request(pool: &SqlitePool, input: SaveRequestInput) -> AppResult<SavedRequest> {
    let name = clean_name(&input.name)?;
    let method = clean_method(&input.method)?;
    input.data.validate()?;
    let data = serde_json::to_string(&input.data)
        .map_err(|e| AppError::Database(format!("could not encode request: {e}")))?;
    let now = now_ms();

    let id = match input.id {
        Some(id) => {
            let r = sqlx::query(
                "UPDATE requests SET name = ?, method = ?, url = ?, data = ?, updated_at = ? WHERE id = ?",
            )
            .bind(&name)
            .bind(&method)
            .bind(&input.url)
            .bind(&data)
            .bind(now)
            .bind(&id)
            .execute(pool)
            .await?;
            expect_changed(r, "The request")?;
            id
        }
        None => {
            ensure_collection(pool, &input.collection_id).await?;
            if let Some(folder) = &input.folder_id {
                ensure_folder_in(pool, &input.collection_id, folder).await?;
            }
            let id = new_id();
            // New requests go to the end of their folder.
            sqlx::query(
                "INSERT INTO requests (id, collection_id, folder_id, name, method, url, data, created_at, updated_at, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?,
                   (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM requests WHERE collection_id = ? AND folder_id IS ?))",
            )
            .bind(&id)
            .bind(&input.collection_id)
            .bind(&input.folder_id)
            .bind(&name)
            .bind(&method)
            .bind(&input.url)
            .bind(&data)
            .bind(now)
            .bind(now)
            .bind(&input.collection_id)
            .bind(&input.folder_id)
            .execute(pool)
            .await?;
            id
        }
    };
    get_request(pool, &id).await
}

pub async fn rename_request(pool: &SqlitePool, id: &str, name: &str) -> AppResult<()> {
    let name = clean_name(name)?;
    let r = sqlx::query("UPDATE requests SET name = ?, updated_at = ? WHERE id = ?")
        .bind(name)
        .bind(now_ms())
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The request")
}

/// Copies a request next to the original, named "<name> copy".
pub async fn duplicate_request(pool: &SqlitePool, id: &str) -> AppResult<SavedRequest> {
    let original = get_request(pool, id).await?;
    let mut name = format!("{} copy", original.name);
    if name.chars().count() > super::models::MAX_NAME_LEN {
        name = original.name.clone();
    }
    save_request(
        pool,
        SaveRequestInput {
            id: None,
            collection_id: original.collection_id,
            folder_id: original.folder_id,
            name,
            method: original.method,
            url: original.url,
            data: original.data,
        },
    )
    .await
}

/// Moves a request into a folder or collection (`folder_id = None` places it
/// at the collection's top level), before the sibling `before_id`, or at the
/// end when `before_id` is `None`. Siblings are renumbered so the order stays
/// dense.
pub async fn move_request(
    pool: &SqlitePool,
    id: &str,
    collection_id: &str,
    folder_id: Option<&str>,
    before_id: Option<&str>,
) -> AppResult<()> {
    ensure_collection(pool, collection_id).await?;
    if let Some(folder) = folder_id {
        ensure_folder_in(pool, collection_id, folder).await?;
    }
    let mut tx = pool.begin().await?;
    let r = sqlx::query(
        "UPDATE requests SET collection_id = ?, folder_id = ?, updated_at = ? WHERE id = ?",
    )
    .bind(collection_id)
    .bind(folder_id)
    .bind(now_ms())
    .bind(id)
    .execute(&mut *tx)
    .await?;
    expect_changed(r, "The request")?;

    let siblings: Vec<(String,)> = sqlx::query_as(
        "SELECT id FROM requests WHERE collection_id = ? AND folder_id IS ? AND id != ?
         ORDER BY sort_order, created_at, id",
    )
    .bind(collection_id)
    .bind(folder_id)
    .bind(id)
    .fetch_all(&mut *tx)
    .await?;
    let mut order: Vec<String> = siblings.into_iter().map(|(s,)| s).collect();
    let at = before_id
        .and_then(|b| order.iter().position(|s| s == b))
        .unwrap_or(order.len());
    order.insert(at, id.to_string());
    for (i, rid) in order.iter().enumerate() {
        sqlx::query("UPDATE requests SET sort_order = ? WHERE id = ?")
            .bind(i as i64)
            .bind(rid)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn delete_request(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let r = sqlx::query("DELETE FROM requests WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The request")
}

// ---------------------------------------------------------------- secrets support

/// Ids of all requests in a collection (used to remove their secrets).
pub async fn request_ids_in_collection(
    pool: &SqlitePool,
    collection_id: &str,
) -> AppResult<Vec<String>> {
    let rows: Vec<(String,)> = sqlx::query_as("SELECT id FROM requests WHERE collection_id = ?")
        .bind(collection_id)
        .fetch_all(pool)
        .await?;
    Ok(rows.into_iter().map(|(id,)| id).collect())
}

/// Ids of all requests in a folder and its sub-folders.
pub async fn request_ids_in_folder(pool: &SqlitePool, folder_id: &str) -> AppResult<Vec<String>> {
    let rows: Vec<(String,)> = sqlx::query_as(
        "WITH RECURSIVE tree(id) AS (
             SELECT id FROM folders WHERE id = ?
             UNION ALL
             SELECT f.id FROM folders f JOIN tree t ON f.parent_id = t.id
         )
         SELECT r.id FROM requests r WHERE r.folder_id IN (SELECT id FROM tree)",
    )
    .bind(folder_id)
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(|(id,)| id).collect())
}

/// Every saved request's id and data (used by the one-time secrets migration).
pub async fn all_request_data(pool: &SqlitePool) -> AppResult<Vec<(String, RequestData)>> {
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT id, data FROM requests")
        .fetch_all(pool)
        .await?;
    Ok(rows
        .into_iter()
        .filter_map(|(id, data)| serde_json::from_str(&data).ok().map(|d| (id, d)))
        .collect())
}

/// Replaces a request's data without touching its other fields.
pub async fn update_request_data(pool: &SqlitePool, id: &str, data: &RequestData) -> AppResult<()> {
    let data = serde_json::to_string(data)
        .map_err(|e| AppError::Database(format!("could not encode request: {e}")))?;
    let r = sqlx::query("UPDATE requests SET data = ? WHERE id = ?")
        .bind(data)
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The request")
}

// ---------------------------------------------------------------- import

/// Upper bound on folders + requests in one imported collection.
pub const MAX_IMPORT_ITEMS: usize = 20_000;
/// Folder nesting limit for imports.
pub const MAX_IMPORT_DEPTH: usize = 32;

/// A collection parsed from an external format (Postman, OpenAPI, …).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportCollection {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub items: Vec<ImportItem>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ImportItem {
    Folder {
        name: String,
        #[serde(default)]
        items: Vec<ImportItem>,
    },
    Request {
        name: String,
        method: String,
        url: String,
        #[serde(default)]
        data: Box<RequestData>,
    },
}

/// Like [`clean_name`], but never fails: imported names are trimmed, cut to
/// the length limit, and empty names get a fallback.
fn import_name(name: &str, fallback: &str) -> String {
    let name = name.trim();
    if name.is_empty() {
        return fallback.to_string();
    }
    name.chars().take(super::models::MAX_NAME_LEN).collect()
}

/// Counts items and checks the nesting depth before anything is written.
fn check_import(items: &[ImportItem], depth: usize, count: &mut usize) -> AppResult<()> {
    if depth > MAX_IMPORT_DEPTH {
        return Err(AppError::InvalidInput(format!(
            "Folders are nested deeper than {MAX_IMPORT_DEPTH} levels."
        )));
    }
    for item in items {
        *count += 1;
        if *count > MAX_IMPORT_ITEMS {
            return Err(AppError::InvalidInput(format!(
                "The collection has more than {MAX_IMPORT_ITEMS} folders and requests."
            )));
        }
        match item {
            ImportItem::Folder { items, .. } => check_import(items, depth + 1, count)?,
            ImportItem::Request { data, .. } => data.validate()?,
        }
    }
    Ok(())
}

/// Creates a collection with all of its folders and requests in one
/// transaction: either everything is imported or nothing. Returns the new
/// collection and the id and data of every created request, so the caller
/// can move secrets to the credential store. `strip` is applied to request
/// data before it is written (e.g. to remove secrets).
pub async fn import_collection(
    pool: &SqlitePool,
    input: &ImportCollection,
    strip: impl Fn(&RequestData) -> RequestData,
) -> AppResult<(Collection, Vec<(String, RequestData)>)> {
    let mut count = 0;
    check_import(&input.items, 0, &mut count)?;

    let now = now_ms();
    let collection = Collection {
        id: new_id(),
        name: import_name(&input.name, "Imported collection"),
        description: input.description.clone(),
        created_at: now,
        updated_at: now,
    };
    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO collections (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&collection.id)
    .bind(&collection.name)
    .bind(&collection.description)
    .bind(now)
    .bind(now)
    .execute(&mut *tx)
    .await?;

    let mut created = Vec::new();
    // Depth-first with an explicit stack: (parent folder, items).
    let mut stack: Vec<(Option<String>, &[ImportItem])> = vec![(None, &input.items)];
    // Keeps creation order stable inside each parent.
    let mut tick = now;
    while let Some((parent, items)) = stack.pop() {
        let mut sort_order = 0i64;
        for item in items {
            tick += 1;
            match item {
                ImportItem::Folder { name, items } => {
                    let id = new_id();
                    sqlx::query(
                        "INSERT INTO folders (id, collection_id, parent_id, name, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?)",
                    )
                    .bind(&id)
                    .bind(&collection.id)
                    .bind(&parent)
                    .bind(import_name(name, "Folder"))
                    .bind(tick)
                    .bind(tick)
                    .execute(&mut *tx)
                    .await?;
                    stack.push((Some(id), items));
                }
                ImportItem::Request {
                    name,
                    method,
                    url,
                    data,
                } => {
                    let id = new_id();
                    let method = clean_method(method).unwrap_or_else(|_| "GET".into());
                    let stored = serde_json::to_string(&strip(data)).map_err(|e| {
                        AppError::Database(format!("could not encode request: {e}"))
                    })?;
                    sqlx::query(
                        "INSERT INTO requests (id, collection_id, folder_id, name, method, url, data, created_at, updated_at, sort_order)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    )
                    .bind(&id)
                    .bind(&collection.id)
                    .bind(&parent)
                    .bind(import_name(name, "Request"))
                    .bind(&method)
                    .bind(url)
                    .bind(stored)
                    .bind(tick)
                    .bind(tick)
                    .bind(sort_order)
                    .execute(&mut *tx)
                    .await?;
                    sort_order += 1;
                    created.push((id, (**data).clone()));
                }
            }
        }
    }
    tx.commit().await?;
    Ok((collection, created))
}
