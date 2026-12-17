//! Persisted data shapes. They mirror the frontend's request draft so a saved
//! request round-trips without loss.

use serde::{Deserialize, Serialize};

use crate::{AppError, AppResult};

pub const MAX_NAME_LEN: usize = 200;

fn yes() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct KvRow {
    pub id: String,
    pub key: String,
    pub value: String,
    #[serde(default = "yes")]
    pub enabled: bool,
    /// "text" (or empty) or "file"; only used by form-data rows.
    #[serde(rename = "type")]
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct BasicCreds {
    pub username: String,
    pub password: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct BearerCreds {
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct ApiKeyCreds {
    pub key: String,
    pub value: String,
    pub add_to: String,
}

impl Default for ApiKeyCreds {
    fn default() -> Self {
        Self {
            key: String::new(),
            value: String::new(),
            add_to: "header".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct DraftAuth {
    #[serde(rename = "type")]
    pub kind: String,
    pub basic: BasicCreds,
    pub bearer: BearerCreds,
    pub api_key: ApiKeyCreds,
}

impl Default for DraftAuth {
    fn default() -> Self {
        Self {
            kind: "none".into(),
            basic: BasicCreds::default(),
            bearer: BearerCreds::default(),
            api_key: ApiKeyCreds::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct DraftBody {
    pub mode: String,
    pub raw: String,
    pub form: Vec<KvRow>,
    /// File sent by the "binary" body mode.
    pub binary_path: String,
}

impl Default for DraftBody {
    fn default() -> Self {
        Self {
            mode: "none".into(),
            raw: String::new(),
            form: Vec::new(),
            binary_path: String::new(),
        }
    }
}

/// Everything about a request except its identity, name, method and URL.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RequestData {
    pub params: Vec<KvRow>,
    pub headers: Vec<KvRow>,
    pub auth: DraftAuth,
    pub body: DraftBody,
    pub description: String,
}

impl RequestData {
    pub fn validate(&self) -> AppResult<()> {
        if !matches!(
            self.auth.kind.as_str(),
            "none" | "basic" | "bearer" | "apikey"
        ) {
            return Err(AppError::InvalidInput(format!(
                "unknown auth type \"{}\"",
                self.auth.kind
            )));
        }
        if !matches!(self.auth.api_key.add_to.as_str(), "header" | "query") {
            return Err(AppError::InvalidInput(
                "API key must be added to header or query".into(),
            ));
        }
        if !matches!(
            self.body.mode.as_str(),
            "none" | "json" | "text" | "form-urlencoded" | "form-data" | "binary"
        ) {
            return Err(AppError::InvalidInput(format!(
                "unknown body mode \"{}\"",
                self.body.mode
            )));
        }
        if let Some(row) = self
            .body
            .form
            .iter()
            .find(|r| !matches!(r.kind.as_str(), "" | "text" | "file"))
        {
            return Err(AppError::InvalidInput(format!(
                "unknown form field type \"{}\"",
                row.kind
            )));
        }
        Ok(())
    }
}

/// Trims and checks a user-provided name.
pub fn clean_name(name: &str) -> AppResult<String> {
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::InvalidInput("Name cannot be empty.".into()));
    }
    if name.chars().count() > MAX_NAME_LEN {
        return Err(AppError::InvalidInput(format!(
            "Name is longer than {MAX_NAME_LEN} characters."
        )));
    }
    Ok(name.to_string())
}

/// Validates an HTTP method token (RFC 9110 `token`), upper-cased.
pub fn clean_method(method: &str) -> AppResult<String> {
    let m = method.trim().to_ascii_uppercase();
    let valid = !m.is_empty()
        && m.len() <= 32
        && m.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&b));
    if valid {
        Ok(m)
    } else {
        Err(AppError::InvalidInput(format!(
            "Invalid HTTP method \"{method}\"."
        )))
    }
}
