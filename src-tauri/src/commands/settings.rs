use tauri::State;

use crate::db::settings::{self, AppSettings};
use crate::db::{Db, SettingsState};
use crate::AppResult;

#[tauri::command]
pub fn get_settings(state: State<'_, SettingsState>) -> AppSettings {
    state.get()
}

#[tauri::command]
pub async fn update_settings(
    db: State<'_, Db>,
    state: State<'_, SettingsState>,
    settings: AppSettings,
) -> AppResult<AppSettings> {
    settings::save(&db.0, &settings).await?;
    state.set(settings.clone());
    Ok(settings)
}
