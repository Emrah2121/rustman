//! Tauri command handlers. Keep these thin: validate input, delegate to
//! services, map errors to [`crate::AppError`].

pub mod app;
pub mod collections;
pub mod environments;
pub mod history;
pub mod http;
pub mod settings;
