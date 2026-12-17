use std::sync::OnceLock;
use std::time::Duration;

use crate::{AppError, AppResult};

const USER_AGENT: &str = concat!("Rustman/", env!("CARGO_PKG_VERSION"));

/// Lazily created, shared HTTP clients.
///
/// Reusing a client keeps connection pooling and TLS session reuse working.
/// Redirect policy is a client-level setting in reqwest, so there is one client
/// per policy. Idle connections are dropped after a short time.
#[derive(Default)]
pub struct HttpClients {
    follow: OnceLock<reqwest::Client>,
    no_follow: OnceLock<reqwest::Client>,
}

impl HttpClients {
    pub fn get(&self, follow_redirects: bool) -> AppResult<&reqwest::Client> {
        let cell = if follow_redirects {
            &self.follow
        } else {
            &self.no_follow
        };
        if let Some(client) = cell.get() {
            return Ok(client);
        }
        let client = build_client(follow_redirects)?;
        Ok(cell.get_or_init(|| client))
    }
}

fn build_client(follow_redirects: bool) -> AppResult<reqwest::Client> {
    let redirect = if follow_redirects {
        reqwest::redirect::Policy::limited(10)
    } else {
        reqwest::redirect::Policy::none()
    };
    reqwest::Client::builder()
        .user_agent(USER_AGENT)
        .redirect(redirect)
        .connect_timeout(Duration::from_secs(30))
        .pool_idle_timeout(Duration::from_secs(30))
        .pool_max_idle_per_host(4)
        .build()
        .map_err(|e| AppError::Http(format!("could not initialise HTTP client: {e}")))
}
