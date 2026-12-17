//! HTTP execution engine.
//!
//! All requests are built and executed here, in Rust. The frontend only sends a
//! [`HttpRequestSpec`] and receives a [`HttpResponseData`].

mod client;
mod cookies;
mod engine;
mod json;
mod model;

pub use client::HttpClients;
pub use cookies::parse_set_cookie;
pub use engine::{build_request, execute, normalize_url};
pub use json::pretty_print;
pub use model::*;
