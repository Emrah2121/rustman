//! Rustman application core.
//!
//! The frontend is a thin view layer: all I/O (HTTP, database, filesystem)
//! lives in this crate and is exposed through Tauri commands.

pub mod commands;
pub mod db;
pub mod error;
pub mod http;
pub mod secrets;
pub mod vault;

pub use error::{AppError, AppResult};

use tauri::Manager;

const DATABASE_FILE: &str = "rustman.db";

/// Builds and runs the Tauri application.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let pool = tauri::async_runtime::block_on(db::open(&dir.join(DATABASE_FILE)))?;
            let settings = tauri::async_runtime::block_on(db::settings::load(&pool))?;
            let secrets = secrets::Secrets::keyring();
            // Requests saved by Rustman 0.3 and earlier kept auth secrets in the
            // database; move them to the credential store in the background.
            // If the store is unavailable they stay where they are.
            {
                let pool = pool.clone();
                let secrets = secrets.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = vault::migrate_plaintext_request_secrets(&pool, &secrets).await;
                });
            }
            app.manage(secrets);
            app.manage(db::Db(pool));
            app.manage(db::SettingsState(std::sync::RwLock::new(settings)));
            Ok(())
        })
        .manage(commands::http::HttpState::default())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::http::send_request,
            commands::http::cancel_request,
            commands::http::pick_file,
            commands::http::save_response,
            commands::http::save_text_file,
            commands::environments::list_environments,
            commands::environments::create_environment,
            commands::environments::update_environment,
            commands::environments::delete_environment,
            commands::environments::duplicate_environment,
            commands::collections::list_collections,
            commands::collections::create_collection,
            commands::collections::rename_collection,
            commands::collections::delete_collection,
            commands::collections::create_folder,
            commands::collections::rename_folder,
            commands::collections::delete_folder,
            commands::collections::get_request,
            commands::collections::save_request,
            commands::collections::rename_request,
            commands::collections::duplicate_request,
            commands::collections::move_request,
            commands::collections::delete_request,
            commands::collections::import_collection,
            commands::history::list_history,
            commands::history::get_history_request,
            commands::history::delete_history_entry,
            commands::history::clear_history,
            commands::settings::get_settings,
            commands::settings::update_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Rustman");
}
