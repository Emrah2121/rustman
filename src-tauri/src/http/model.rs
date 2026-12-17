use serde::{Deserialize, Serialize};

/// Default request timeout when none is given.
pub const DEFAULT_TIMEOUT_MS: u64 = 30_000;
/// Maximum number of response body bytes kept in memory and sent to the UI.
pub const MAX_BODY_BYTES: usize = 20 * 1024 * 1024;

fn enabled_default() -> bool {
    true
}

/// Kind of a form-data field: plain text, or a file whose path is the value.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum FieldKind {
    #[default]
    Text,
    File,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeyValue {
    pub key: String,
    pub value: String,
    #[serde(default = "enabled_default")]
    pub enabled: bool,
    /// Only meaningful in form-data bodies.
    #[serde(default, rename = "type")]
    pub kind: FieldKind,
}

impl KeyValue {
    pub fn new(key: impl Into<String>, value: impl Into<String>) -> Self {
        Self {
            key: key.into(),
            value: value.into(),
            enabled: true,
            kind: FieldKind::Text,
        }
    }

    /// Rows that are disabled or have an empty key are not sent.
    pub fn is_active(&self) -> bool {
        self.enabled && !self.key.trim().is_empty()
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum ApiKeyLocation {
    #[default]
    Header,
    Query,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Auth {
    #[default]
    None,
    Basic {
        username: String,
        password: String,
    },
    Bearer {
        token: String,
    },
    #[serde(rename = "apikey", rename_all = "camelCase")]
    ApiKey {
        key: String,
        value: String,
        #[serde(default)]
        add_to: ApiKeyLocation,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(tag = "mode", rename_all = "kebab-case")]
pub enum Body {
    #[default]
    None,
    Json {
        text: String,
    },
    Text {
        text: String,
    },
    FormUrlencoded {
        fields: Vec<KeyValue>,
    },
    FormData {
        fields: Vec<KeyValue>,
    },
    /// Sends a file's bytes as the body.
    Binary {
        path: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct RequestOptions {
    pub timeout_ms: u64,
    pub follow_redirects: bool,
}

impl Default for RequestOptions {
    fn default() -> Self {
        Self {
            timeout_ms: DEFAULT_TIMEOUT_MS,
            follow_redirects: true,
        }
    }
}

/// A request as described by the user, before execution.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestSpec {
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub headers: Vec<KeyValue>,
    #[serde(default)]
    pub auth: Auth,
    #[serde(default)]
    pub body: Body,
    #[serde(default)]
    pub options: RequestOptions,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct HeaderPair {
    pub name: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Cookie {
    pub name: String,
    pub value: String,
    pub domain: Option<String>,
    pub path: Option<String>,
    pub expires: Option<String>,
    pub max_age: Option<String>,
    pub http_only: bool,
    pub secure: bool,
    pub same_site: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum BodyLanguage {
    Json,
    Html,
    Xml,
    Text,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ResponseBody {
    Empty,
    Text {
        text: String,
        /// Formatted copy for JSON bodies; `None` when not applicable.
        pretty: Option<String>,
        language: BodyLanguage,
        truncated: bool,
    },
    Binary {
        truncated: bool,
    },
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Timing {
    /// Time until the response headers arrived.
    pub headers_ms: f64,
    /// Time until the whole body was read.
    pub total_ms: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Size {
    pub headers_bytes: u64,
    /// Decoded body size (after gzip/brotli/deflate decompression).
    pub body_bytes: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponseData {
    /// Identifies the response, e.g. to save its body later. Set by the
    /// command layer; empty when not tracked.
    pub id: String,
    pub status: u16,
    pub status_text: String,
    pub http_version: String,
    /// Final URL after redirects.
    pub url: String,
    pub content_type: Option<String>,
    pub headers: Vec<HeaderPair>,
    pub cookies: Vec<Cookie>,
    pub body: ResponseBody,
    pub timing: Timing,
    pub size: Size,
}
