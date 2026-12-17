//! Tauri command handlers. Keep these thin: validate input, delegate to
//! services, map errors to [`crate::AppError`].

pub mod app;
pub mod http;
