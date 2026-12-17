//! Application-wide error type.
//!
//! Errors are serialised to the frontend as `{ "kind": "...", "message": "..." }`
//! so the UI can react to the category without parsing strings.

use serde::{Serialize, Serializer};

pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("invalid input: {0}")]
    InvalidInput(String),

    #[error("not found: {0}")]
    NotFound(String),

    #[error("{0}")]
    Timeout(String),

    #[error("Could not connect: {0}")]
    Connection(String),

    #[error("TLS error: {0}")]
    Tls(String),

    #[error("{0}")]
    Http(String),

    #[error("The request was cancelled.")]
    Cancelled,

    #[error("Database error: {0}")]
    Database(String),

    #[error("{0}")]
    Secret(String),

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("{0}")]
    Tauri(#[from] tauri::Error),
}

impl AppError {
    /// Stable, machine-readable category for the frontend.
    pub fn kind(&self) -> &'static str {
        match self {
            AppError::InvalidInput(_) => "invalid_input",
            AppError::NotFound(_) => "not_found",
            AppError::Timeout(_) => "timeout",
            AppError::Connection(_) => "connection",
            AppError::Tls(_) => "tls",
            AppError::Http(_) => "http",
            AppError::Cancelled => "cancelled",
            AppError::Database(_) => "database",
            AppError::Secret(_) => "secret",
            AppError::Io(_) => "io",
            AppError::Tauri(_) => "internal",
        }
    }
}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        match err {
            sqlx::Error::RowNotFound => AppError::NotFound("record not found".into()),
            other => AppError::Database(other.to_string()),
        }
    }
}

impl From<sqlx::migrate::MigrateError> for AppError {
    fn from(err: sqlx::migrate::MigrateError) -> Self {
        AppError::Database(format!("migration failed: {err}"))
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("kind", self.kind())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialises_kind_and_message() {
        let err = AppError::InvalidInput("URL is empty".into());
        let json = serde_json::to_value(&err).unwrap();
        assert_eq!(json["kind"], "invalid_input");
        assert_eq!(json["message"], "invalid input: URL is empty");

        let json = serde_json::to_value(AppError::Cancelled).unwrap();
        assert_eq!(json["kind"], "cancelled");
    }

    #[test]
    fn io_errors_convert() {
        let io = std::io::Error::new(std::io::ErrorKind::PermissionDenied, "denied");
        let err: AppError = io.into();
        assert_eq!(err.kind(), "io");
    }
}
