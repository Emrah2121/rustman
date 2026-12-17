//! HTTP execution engine.
//!
//! All requests are built and executed here, in Rust. The frontend only sends a
//! [`HttpRequestSpec`] and receives a [`HttpResponseData`].

mod client;
mod cookies;
mod engine;
mod json;
mod model;
pub mod variables;

pub use client::HttpClients;
pub use cookies::parse_set_cookie;
pub use engine::{build_request, execute, execute_with_body, guess_mime, normalize_url};
pub use json::pretty_print;
pub use model::*;
