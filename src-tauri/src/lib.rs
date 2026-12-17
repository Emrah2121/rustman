//! Rustman application core.
//!
//! The frontend is a thin view layer: all I/O (HTTP, database, filesystem)
//! lives in this crate and is exposed through Tauri commands.

pub mod commands;
pub mod error;
pub mod http;

pub use error::{AppError, AppResult};

/// Builds and runs the Tauri application.
pub fn run() {
    tauri::Builder::default()
        .manage(commands::http::HttpState::default())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::http::send_request,
            commands::http::cancel_request,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Rustman");
}
