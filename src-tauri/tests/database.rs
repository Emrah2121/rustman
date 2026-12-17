//! Database tests against an in-memory SQLite database with real migrations.

use rustman_lib::db::collections::{self, SaveRequestInput};
use rustman_lib::db::history::{self, Outcome};
use rustman_lib::db::models::{KvRow, RequestData};
use rustman_lib::db::open_in_memory;
use rustman_lib::db::settings::{self, AppSettings};
use rustman_lib::http::{Auth, Body, HttpRequestSpec, KeyValue, RequestOptions};
use rustman_lib::AppError;

fn input(collection: &str, folder: Option<&str>, name: &str) -> SaveRequestInput {
    SaveRequestInput {
        id: None,
        collection_id: collection.into(),
        folder_id: folder.map(str::to_string),
        name: name.into(),
        method: "post".into(),
        url: "https://api.test/users".into(),
        data: RequestData {
            headers: vec![KvRow {
                id: "h1".into(),
                key: "Accept".into(),
                value: "application/json".into(),
                enabled: true,
                ..KvRow::default()
            }],
            description: "Creates a user".into(),
            ..RequestData::default()
        },
    }
}

#[tokio::test]
async fn collections_folders_and_requests_round_trip() {
    let pool = open_in_memory().await.unwrap();
    let col = collections::create_collection(&pool, "  Users API ")
        .await
        .unwrap();
    assert_eq!(col.name, "Users API");

    let folder = collections::create_folder(&pool, &col.id, None, "Admin")
        .await
        .unwrap();
    let sub = collections::create_folder(&pool, &col.id, Some(&folder.id), "Nested")
        .await
        .unwrap();
    let saved = collections::save_request(&pool, input(&col.id, Some(&folder.id), "Create user"))
        .await
        .unwrap();
    assert_eq!(saved.method, "POST");
    assert_eq!(saved.data.headers[0].key, "Accept");
    assert_eq!(saved.data.description, "Creates a user");

    let tree = collections::list_tree(&pool).await.unwrap();
    assert_eq!(tree.len(), 1);
    assert_eq!(tree[0].folders.len(), 2);
    assert_eq!(tree[0].requests.len(), 1);
    assert_eq!(
        tree[0].requests[0].folder_id.as_deref(),
        Some(folder.id.as_str())
    );

    // Update keeps the location and changes the content.
    let mut update = input(&col.id, None, "Create admin");
    update.id = Some(saved.id.clone());
    update.method = "PUT".into();
    let updated = collections::save_request(&pool, update).await.unwrap();
    assert_eq!(updated.name, "Create admin");
    assert_eq!(updated.method, "PUT");
    assert_eq!(updated.folder_id.as_deref(), Some(folder.id.as_str()));

    // Rename everything.
    collections::rename_collection(&pool, &col.id, "Renamed")
        .await
        .unwrap();
    collections::rename_folder(&pool, &sub.id, "Deep")
        .await
        .unwrap();
    collections::rename_request(&pool, &saved.id, "Make admin")
        .await
        .unwrap();
    let tree = collections::list_tree(&pool).await.unwrap();
    assert_eq!(tree[0].collection.name, "Renamed");
    assert!(tree[0].folders.iter().any(|f| f.name == "Deep"));
    assert_eq!(tree[0].requests[0].name, "Make admin");
}

#[tokio::test]
async fn duplicate_move_and_delete_requests() {
    let pool = open_in_memory().await.unwrap();
    let col = collections::create_collection(&pool, "A").await.unwrap();
    let other = collections::create_collection(&pool, "B").await.unwrap();
    let folder = collections::create_folder(&pool, &other.id, None, "F")
        .await
        .unwrap();
    let req = collections::save_request(&pool, input(&col.id, None, "Ping"))
        .await
        .unwrap();

    let copy = collections::duplicate_request(&pool, &req.id)
        .await
        .unwrap();
    assert_ne!(copy.id, req.id);
    assert_eq!(copy.name, "Ping copy");
    assert_eq!(copy.data, req.data);

    collections::move_request(&pool, &copy.id, &other.id, Some(&folder.id))
        .await
        .unwrap();
    let moved = collections::get_request(&pool, &copy.id).await.unwrap();
    assert_eq!(moved.collection_id, other.id);
    assert_eq!(moved.folder_id.as_deref(), Some(folder.id.as_str()));

    // A folder from another collection is rejected.
    let err = collections::move_request(&pool, &req.id, &col.id, Some(&folder.id))
        .await
        .unwrap_err();
    assert!(matches!(err, AppError::NotFound(_)), "{err:?}");

    collections::delete_request(&pool, &req.id).await.unwrap();
    assert!(matches!(
        collections::get_request(&pool, &req.id).await,
        Err(AppError::NotFound(_))
    ));
    assert!(matches!(
        collections::delete_request(&pool, &req.id).await,
        Err(AppError::NotFound(_))
    ));
}

#[tokio::test]
async fn deleting_cascades_to_children() {
    let pool = open_in_memory().await.unwrap();
    let col = collections::create_collection(&pool, "C").await.unwrap();
    let f1 = collections::create_folder(&pool, &col.id, None, "F1")
        .await
        .unwrap();
    let f2 = collections::create_folder(&pool, &col.id, Some(&f1.id), "F2")
        .await
        .unwrap();
    let in_f2 = collections::save_request(&pool, input(&col.id, Some(&f2.id), "deep"))
        .await
        .unwrap();
    let top = collections::save_request(&pool, input(&col.id, None, "top"))
        .await
        .unwrap();

    collections::delete_folder(&pool, &f1.id).await.unwrap();
    let tree = collections::list_tree(&pool).await.unwrap();
    assert!(
        tree[0].folders.is_empty(),
        "sub-folder removed with its parent"
    );
    assert_eq!(tree[0].requests.len(), 1);
    assert!(collections::get_request(&pool, &in_f2.id).await.is_err());

    collections::delete_collection(&pool, &col.id)
        .await
        .unwrap();
    assert!(collections::list_tree(&pool).await.unwrap().is_empty());
    assert!(collections::get_request(&pool, &top.id).await.is_err());
}

#[tokio::test]
async fn validates_input() {
    let pool = open_in_memory().await.unwrap();
    assert!(matches!(
        collections::create_collection(&pool, "   ").await,
        Err(AppError::InvalidInput(_))
    ));
    assert!(matches!(
        collections::create_collection(&pool, &"x".repeat(201)).await,
        Err(AppError::InvalidInput(_))
    ));
    let col = collections::create_collection(&pool, "C").await.unwrap();
    let mut bad = input(&col.id, None, "r");
    bad.method = "GE T".into();
    assert!(matches!(
        collections::save_request(&pool, bad).await,
        Err(AppError::InvalidInput(_))
    ));

    let mut bad = input(&col.id, None, "r");
    bad.data.body.mode = "graphql".into();
    assert!(matches!(
        collections::save_request(&pool, bad).await,
        Err(AppError::InvalidInput(_))
    ));

    assert!(matches!(
        collections::save_request(&pool, input("missing", None, "r")).await,
        Err(AppError::NotFound(_))
    ));
    // Values that look like SQL are stored as plain data.
    let tricky = collections::create_collection(&pool, "x'); DROP TABLE requests; --")
        .await
        .unwrap();
    assert_eq!(tricky.name, "x'); DROP TABLE requests; --");
    assert_eq!(collections::list_tree(&pool).await.unwrap().len(), 2);
}

fn spec() -> HttpRequestSpec {
    HttpRequestSpec {
        method: "get".into(),
        url: "https://api.test/items".into(),
        headers: vec![
            KeyValue::new("Accept", "application/json"),
            KeyValue::new("Authorization", "Bearer secret-1"),
            KeyValue::new("X-Api-Key", "secret-2"),
        ],
        auth: Auth::Bearer {
            token: "secret-3".into(),
        },
        body: Body::None,
        options: RequestOptions::default(),
    }
}

#[tokio::test]
async fn history_records_pages_and_redacts_secrets() {
    let pool = open_in_memory().await.unwrap();
    let ok = Outcome {
        status: Some(200),
        duration_ms: Some(12.5),
        error: None,
    };
    let first = history::add(&pool, &spec(), ok).await.unwrap();
    let second = history::add(
        &pool,
        &spec(),
        Outcome {
            status: None,
            duration_ms: None,
            error: Some("timeout"),
        },
    )
    .await
    .unwrap();

    let page = history::list(&pool, None, 10).await.unwrap();
    assert_eq!(
        page.iter().map(|e| e.id).collect::<Vec<_>>(),
        vec![second, first]
    );
    assert_eq!(page[1].method, "GET");
    assert_eq!(page[1].status, Some(200));
    assert_eq!(page[0].error.as_deref(), Some("timeout"));

    let older = history::list(&pool, Some(second), 10).await.unwrap();
    assert_eq!(older.len(), 1);

    let stored = history::get_request(&pool, first).await.unwrap();
    let json = serde_json::to_string(&stored).unwrap();
    assert!(!json.contains("secret"), "{json}");
    assert_eq!(stored.headers[0].value, "application/json");

    history::delete(&pool, first).await.unwrap();
    assert_eq!(history::list(&pool, None, 10).await.unwrap().len(), 1);
    history::clear(&pool).await.unwrap();
    assert!(history::list(&pool, None, 10).await.unwrap().is_empty());
}

#[tokio::test]
async fn settings_persist_and_validate() {
    let pool = open_in_memory().await.unwrap();
    assert_eq!(settings::load(&pool).await.unwrap(), AppSettings::default());

    let custom = AppSettings {
        theme: "light".into(),
        history_enabled: false,
        timeout_ms: 5_000,
        follow_redirects: false,
        active_environment_id: Some("env-1".into()),
    };
    settings::save(&pool, &custom).await.unwrap();
    assert_eq!(settings::load(&pool).await.unwrap(), custom);

    let invalid = AppSettings {
        timeout_ms: 0,
        ..AppSettings::default()
    };
    assert!(matches!(
        settings::save(&pool, &invalid).await,
        Err(AppError::InvalidInput(_))
    ));
    assert_eq!(settings::load(&pool).await.unwrap(), custom);
}

#[tokio::test]
async fn file_database_survives_reopen() {
    let dir = std::env::temp_dir().join(format!("rustman-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("test.db");
    {
        let pool = rustman_lib::db::open(&path).await.unwrap();
        collections::create_collection(&pool, "Persisted")
            .await
            .unwrap();
        pool.close().await;
    }
    let pool = rustman_lib::db::open(&path).await.unwrap();
    let tree = collections::list_tree(&pool).await.unwrap();
    assert_eq!(tree[0].collection.name, "Persisted");
    pool.close().await;
    let _ = std::fs::remove_dir_all(&dir);
}
