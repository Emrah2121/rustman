//! Environments, secret storage and the plain-text secrets migration, against
//! an in-memory database and an in-memory secret store.

use rustman_lib::db::collections::{self, SaveRequestInput};
use rustman_lib::db::environments::{self, Variable};
use rustman_lib::db::models::RequestData;
use rustman_lib::db::open_in_memory;
use rustman_lib::secrets::{request_key, variable_key, Secrets};
use rustman_lib::vault;
use rustman_lib::AppError;

fn var(id: &str, key: &str, value: &str, secret: bool) -> Variable {
    Variable {
        id: id.into(),
        key: key.into(),
        value: value.into(),
        enabled: true,
        secret,
    }
}

fn data_with_bearer(token: &str) -> RequestData {
    let mut data = RequestData::default();
    data.auth.kind = "bearer".into();
    data.auth.bearer.token = token.into();
    data.auth.basic.username = "kept-in-db".into();
    data
}

async fn raw_data(pool: &sqlx::SqlitePool, id: &str) -> String {
    let (data,): (String,) = sqlx::query_as("SELECT data FROM requests WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .unwrap();
    data
}

#[tokio::test]
async fn environment_crud_and_validation() {
    let pool = open_in_memory().await.unwrap();
    let env = environments::create(&pool, "  Dev ", &[var("v1", "base", "http://x", false)])
        .await
        .unwrap();
    assert_eq!(env.name, "Dev");
    assert_eq!(environments::list(&pool).await.unwrap().len(), 1);

    let updated = environments::update(
        &pool,
        &env.id,
        "Staging",
        &[
            var("v1", "base", "http://y", false),
            var("v2", "k", "v", false),
        ],
    )
    .await
    .unwrap();
    assert_eq!(updated.name, "Staging");
    assert_eq!(updated.variables.len(), 2);

    let dup_ids = [var("a", "x", "", false), var("a", "y", "", false)];
    assert!(matches!(
        environments::create(&pool, "Bad", &dup_ids).await,
        Err(AppError::InvalidInput(_))
    ));
    assert!(matches!(
        environments::create(&pool, "Bad", &[var("a", "{{x}}", "", false)]).await,
        Err(AppError::InvalidInput(_))
    ));
    assert!(matches!(
        environments::create(&pool, "  ", &[]).await,
        Err(AppError::InvalidInput(_))
    ));

    environments::delete(&pool, &env.id).await.unwrap();
    assert!(matches!(
        environments::get(&pool, &env.id).await,
        Err(AppError::NotFound(_))
    ));
}

#[tokio::test]
async fn secret_variables_never_reach_the_database() {
    let pool = open_in_memory().await.unwrap();
    let secrets = Secrets::in_memory();
    let env = environments::create(&pool, "Prod", &[]).await.unwrap();

    let mut vars = vec![
        var("v1", "base", "https://api.test", false),
        var("v2", "token", "s3cr3t", true),
    ];
    vault::store_variable_secrets(&secrets, &env.id, &[], &mut vars).unwrap();
    environments::update(&pool, &env.id, "Prod", &vars)
        .await
        .unwrap();

    let (raw,): (String,) = sqlx::query_as("SELECT variables FROM environments WHERE id = ?")
        .bind(&env.id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(!raw.contains("s3cr3t"), "{raw}");
    assert!(raw.contains("https://api.test"));

    let loaded = vault::load_variables(&pool, &secrets, &env.id)
        .await
        .unwrap();
    assert_eq!(loaded.get("token").map(String::as_str), Some("s3cr3t"));
    assert_eq!(
        loaded.get("base").map(String::as_str),
        Some("https://api.test")
    );

    // Turning a variable non-secret removes its stored value.
    let previous = environments::get(&pool, &env.id).await.unwrap().variables;
    let mut vars = vec![
        var("v1", "base", "https://api.test", false),
        var("v2", "token", "plain", false),
    ];
    vault::store_variable_secrets(&secrets, &env.id, &previous, &mut vars).unwrap();
    assert_eq!(secrets.get(&variable_key(&env.id, "v2")).unwrap(), None);
}

#[tokio::test]
async fn request_secrets_round_trip_through_the_store() {
    let pool = open_in_memory().await.unwrap();
    let secrets = Secrets::in_memory();
    let c = collections::create_collection(&pool, "API").await.unwrap();

    let full = data_with_bearer("tok-123");
    let saved = collections::save_request(
        &pool,
        SaveRequestInput {
            id: None,
            collection_id: c.id.clone(),
            folder_id: None,
            name: "Me".into(),
            method: "GET".into(),
            url: "https://api.test/me".into(),
            data: vault::without_request_secrets(&full),
        },
    )
    .await
    .unwrap();
    vault::store_request_secrets(&secrets, &saved.id, &full).unwrap();

    let raw = raw_data(&pool, &saved.id).await;
    assert!(!raw.contains("tok-123"), "{raw}");
    assert!(raw.contains("kept-in-db"));

    let mut loaded = collections::get_request(&pool, &saved.id).await.unwrap();
    vault::fill_request_secrets(&secrets, &saved.id, &mut loaded.data);
    assert_eq!(loaded.data, full);

    vault::copy_request_secrets(&secrets, &saved.id, "copy-id").unwrap();
    assert_eq!(
        secrets
            .get(&request_key("copy-id", "bearer.token"))
            .unwrap()
            .as_deref(),
        Some("tok-123")
    );
    vault::delete_request_secrets(&secrets, &saved.id);
    assert_eq!(
        secrets
            .get(&request_key(&saved.id, "bearer.token"))
            .unwrap(),
        None
    );
}

#[tokio::test]
async fn migrates_plaintext_secrets_from_older_versions() {
    let pool = open_in_memory().await.unwrap();
    let secrets = Secrets::in_memory();
    let c = collections::create_collection(&pool, "Old").await.unwrap();
    // Saved the way Rustman 0.3 did: secret in the database.
    let saved = collections::save_request(
        &pool,
        SaveRequestInput {
            id: None,
            collection_id: c.id.clone(),
            folder_id: None,
            name: "Legacy".into(),
            method: "GET".into(),
            url: "https://api.test".into(),
            data: data_with_bearer("legacy-token"),
        },
    )
    .await
    .unwrap();
    assert!(raw_data(&pool, &saved.id).await.contains("legacy-token"));

    assert_eq!(
        vault::migrate_plaintext_request_secrets(&pool, &secrets)
            .await
            .unwrap(),
        1
    );
    assert!(!raw_data(&pool, &saved.id).await.contains("legacy-token"));
    assert_eq!(
        secrets
            .get(&request_key(&saved.id, "bearer.token"))
            .unwrap()
            .as_deref(),
        Some("legacy-token")
    );
    // Running again changes nothing.
    assert_eq!(
        vault::migrate_plaintext_request_secrets(&pool, &secrets)
            .await
            .unwrap(),
        0
    );
}

#[tokio::test]
async fn lists_request_ids_in_nested_folders() {
    let pool = open_in_memory().await.unwrap();
    let c = collections::create_collection(&pool, "C").await.unwrap();
    let top = collections::create_folder(&pool, &c.id, None, "Top")
        .await
        .unwrap();
    let inner = collections::create_folder(&pool, &c.id, Some(&top.id), "Inner")
        .await
        .unwrap();
    let mut ids = Vec::new();
    for folder in [None, Some(top.id.clone()), Some(inner.id.clone())] {
        let r = collections::save_request(
            &pool,
            SaveRequestInput {
                id: None,
                collection_id: c.id.clone(),
                folder_id: folder,
                name: "r".into(),
                method: "GET".into(),
                url: String::new(),
                data: RequestData::default(),
            },
        )
        .await
        .unwrap();
        ids.push(r.id);
    }
    let mut in_top = collections::request_ids_in_folder(&pool, &top.id)
        .await
        .unwrap();
    in_top.sort();
    let mut expected = vec![ids[1].clone(), ids[2].clone()];
    expected.sort();
    assert_eq!(in_top, expected);
    assert_eq!(
        collections::request_ids_in_collection(&pool, &c.id)
            .await
            .unwrap()
            .len(),
        3
    );
}
