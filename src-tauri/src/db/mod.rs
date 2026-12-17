//! Local persistence (SQLite via SQLx).
//!
//! All queries use bind parameters; no SQL is built from user input.

pub mod collections;
pub mod environments;
pub mod history;
pub mod models;
pub mod settings;

use std::path::Path;
use std::str::FromStr;
use std::time::Duration;

use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous};
use sqlx::SqlitePool;

use crate::AppResult;

/// Opens (or creates) the database at `path` and applies pending migrations.
pub async fn open(path: &Path) -> AppResult<SqlitePool> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true);
    connect(options).await
}

/// In-memory database for tests.
pub async fn open_in_memory() -> AppResult<SqlitePool> {
    let options = SqliteConnectOptions::from_str("sqlite::memory:")?;
    connect(options).await
}

async fn connect(options: SqliteConnectOptions) -> AppResult<SqlitePool> {
    let options = options
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .busy_timeout(Duration::from_secs(5));
    // A desktop app needs very few connections; an in-memory database must use
    // exactly one, or each connection would see its own empty database.
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .min_connections(1)
        .connect_with(options)
        .await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

/// Current time in Unix epoch milliseconds.
pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

/// Database handle managed by Tauri.
pub struct Db(pub SqlitePool);

/// In-memory copy of the settings, so hot paths (sending requests) do not
/// query the database.
pub struct SettingsState(pub std::sync::RwLock<settings::AppSettings>);

impl SettingsState {
    pub fn get(&self) -> settings::AppSettings {
        self.0.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub fn set(&self, value: settings::AppSettings) {
        *self.0.write().unwrap_or_else(|e| e.into_inner()) = value;
    }
}
