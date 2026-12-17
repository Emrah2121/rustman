//! Application settings stored as key/value pairs.

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme: String,
    pub history_enabled: bool,
    pub timeout_ms: u64,
    pub follow_redirects: bool,
    /// Environment whose variables are applied to requests; `None` = no environment.
    pub active_environment_id: Option<String>,
    /// Save changes to saved requests automatically (otherwise Ctrl+S / Save).
    pub auto_save: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "light".into(),
            history_enabled: true,
            timeout_ms: crate::http::DEFAULT_TIMEOUT_MS,
            follow_redirects: true,
            active_environment_id: None,
            auto_save: false,
        }
    }
}

pub const MAX_TIMEOUT_MS: u64 = 10 * 60 * 1000;

impl AppSettings {
    pub fn validate(&self) -> AppResult<()> {
        if !matches!(self.theme.as_str(), "dark" | "light") {
            return Err(AppError::InvalidInput("theme must be dark or light".into()));
        }
        if !(1..=MAX_TIMEOUT_MS).contains(&self.timeout_ms) {
            return Err(AppError::InvalidInput(format!(
                "Timeout must be between 1 and {MAX_TIMEOUT_MS} ms."
            )));
        }
        Ok(())
    }
}

/// Loads settings; missing or unreadable keys fall back to defaults.
pub async fn load(pool: &SqlitePool) -> AppResult<AppSettings> {
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT key, value FROM application_settings")
        .fetch_all(pool)
        .await?;
    let mut map = serde_json::Map::new();
    for (key, value) in rows {
        if let Ok(v) = serde_json::from_str(&value) {
            map.insert(key, v);
        }
    }
    let settings: AppSettings =
        serde_json::from_value(serde_json::Value::Object(map)).unwrap_or_default();
    Ok(if settings.validate().is_ok() {
        settings
    } else {
        AppSettings::default()
    })
}

pub async fn save(pool: &SqlitePool, settings: &AppSettings) -> AppResult<()> {
    settings.validate()?;
    let value = serde_json::to_value(settings)
        .map_err(|e| AppError::Database(format!("could not encode settings: {e}")))?;
    let mut tx = pool.begin().await?;
    if let serde_json::Value::Object(map) = value {
        for (key, v) in map {
            sqlx::query(
                "INSERT INTO application_settings (key, value) VALUES (?, ?)
                 ON CONFLICT (key) DO UPDATE SET value = excluded.value",
            )
            .bind(key)
            .bind(v.to_string())
            .execute(&mut *tx)
            .await?;
        }
    }
    tx.commit().await?;
    Ok(())
}
