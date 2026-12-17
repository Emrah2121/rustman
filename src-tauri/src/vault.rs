//! Keeps secrets out of the database.
//!
//! Before a saved request or environment is written, its secret values are
//! moved to the credential store and blanked in the data; after reading, they
//! are filled back in. The database therefore never holds passwords, tokens,
//! API keys or secret variable values.

use std::collections::HashMap;

use sqlx::SqlitePool;

use crate::db::collections as requests_repo;
use crate::db::environments::{self as env_repo, Environment, Variable};
use crate::db::models::RequestData;
use crate::secrets::{request_key, variable_key, Secrets};
use crate::AppResult;

/// Auth fields of a saved request that are secrets.
const REQUEST_FIELDS: [&str; 3] = ["basic.password", "bearer.token", "apikey.value"];

fn field_mut<'a>(data: &'a mut RequestData, field: &str) -> &'a mut String {
    match field {
        "basic.password" => &mut data.auth.basic.password,
        "bearer.token" => &mut data.auth.bearer.token,
        _ => &mut data.auth.api_key.value,
    }
}

/// Writes one secret. Empty values are deleted on a best-effort basis, so a
/// machine without a credential store still works when no secrets are used.
fn put(secrets: &Secrets, key: &str, value: &str) -> AppResult<()> {
    if value.is_empty() {
        let _ = secrets.delete(key);
        Ok(())
    } else {
        secrets.set(key, value)
    }
}

/// Reads one secret; an unavailable store reads as "not set".
fn read(secrets: &Secrets, key: &str) -> Option<String> {
    secrets.get(key).ok().flatten()
}

/// Copy of `data` with the secret fields blanked: what goes into the database.
pub fn without_request_secrets(data: &RequestData) -> RequestData {
    let mut data = data.clone();
    for field in REQUEST_FIELDS {
        field_mut(&mut data, field).clear();
    }
    data
}

/// Writes a request's secrets from `data` into the store.
pub fn store_request_secrets(
    secrets: &Secrets,
    request_id: &str,
    data: &RequestData,
) -> AppResult<()> {
    let mut data = data.clone();
    for field in REQUEST_FIELDS {
        put(
            secrets,
            &request_key(request_id, field),
            field_mut(&mut data, field),
        )?;
    }
    Ok(())
}

/// Fills a request's secrets from the store.
pub fn fill_request_secrets(secrets: &Secrets, request_id: &str, data: &mut RequestData) {
    for field in REQUEST_FIELDS {
        if let Some(value) = read(secrets, &request_key(request_id, field)) {
            *field_mut(data, field) = value;
        }
    }
}

/// Removes a request's secrets (best effort: the request itself is already gone).
pub fn delete_request_secrets(secrets: &Secrets, request_id: &str) {
    for field in REQUEST_FIELDS {
        let _ = secrets.delete(&request_key(request_id, field));
    }
}

pub fn copy_request_secrets(secrets: &Secrets, from: &str, to: &str) -> AppResult<()> {
    for field in REQUEST_FIELDS {
        if let Some(value) = read(secrets, &request_key(from, field)) {
            secrets.set(&request_key(to, field), &value)?;
        }
    }
    Ok(())
}

/// One-time move of secrets saved by earlier versions (plain text in the
/// database) into the credential store. Returns how many requests changed.
pub async fn migrate_plaintext_request_secrets(
    pool: &SqlitePool,
    secrets: &Secrets,
) -> AppResult<usize> {
    let mut moved = 0;
    for (id, mut data) in requests_repo::all_request_data(pool).await? {
        let has_plain = REQUEST_FIELDS
            .iter()
            .any(|f| !field_mut(&mut data, f).is_empty());
        if !has_plain {
            continue;
        }
        // Store first, then blank in the database, so nothing is lost if the
        // store fails half way.
        for field in REQUEST_FIELDS {
            let value = field_mut(&mut data, field).clone();
            if !value.is_empty() {
                secrets.set(&request_key(&id, field), &value)?;
            }
        }
        for field in REQUEST_FIELDS {
            field_mut(&mut data, field).clear();
        }
        requests_repo::update_request_data(pool, &id, &data).await?;
        moved += 1;
    }
    Ok(moved)
}

// ------------------------------------------------------------------ environments

/// Moves secret variable values to the store (blanking them in `vars`) and
/// deletes stored values of variables that were removed or are no longer secret.
pub fn store_variable_secrets(
    secrets: &Secrets,
    environment_id: &str,
    previous: &[Variable],
    vars: &mut [Variable],
) -> AppResult<()> {
    for v in vars.iter_mut().filter(|v| v.secret) {
        let value = std::mem::take(&mut v.value);
        put(secrets, &variable_key(environment_id, &v.id), &value)?;
    }
    for old in previous.iter().filter(|o| o.secret) {
        let still_secret = vars.iter().any(|v| v.id == old.id && v.secret);
        if !still_secret {
            let _ = secrets.delete(&variable_key(environment_id, &old.id));
        }
    }
    Ok(())
}

pub fn fill_variable_secrets(secrets: &Secrets, env: &mut Environment) {
    for v in env.variables.iter_mut().filter(|v| v.secret) {
        v.value = read(secrets, &variable_key(&env.id, &v.id)).unwrap_or_default();
    }
}

pub fn delete_variable_secrets(secrets: &Secrets, env: &Environment) {
    for v in env.variables.iter().filter(|v| v.secret) {
        let _ = secrets.delete(&variable_key(&env.id, &v.id));
    }
}

/// Enabled variables of an environment, secrets included, for request resolution.
pub async fn load_variables(
    pool: &SqlitePool,
    secrets: &Secrets,
    environment_id: &str,
) -> AppResult<HashMap<String, String>> {
    let mut env = env_repo::get(pool, environment_id).await?;
    fill_variable_secrets(secrets, &mut env);
    Ok(env
        .variables
        .into_iter()
        .filter(|v| v.enabled && !v.key.trim().is_empty())
        .map(|v| (v.key.trim().to_string(), v.value))
        .collect())
}
