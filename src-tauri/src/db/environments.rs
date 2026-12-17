//! Environments and their variables.
//!
//! Secret variables are stored here without their value; the value lives in
//! the OS credential store (see `crate::secrets`) and is filled in by the
//! command layer.

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};

use super::collections::{expect_changed, not_found};
use super::models::clean_name;
use super::{new_id, now_ms};
use crate::{AppError, AppResult};

/// Upper bound to keep a single environment reasonable.
pub const MAX_VARIABLES: usize = 1000;

fn yes() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Variable {
    pub id: String,
    pub key: String,
    pub value: String,
    #[serde(default = "yes")]
    pub enabled: bool,
    /// Secret values are masked in the UI and kept in the credential store.
    pub secret: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Environment {
    pub id: String,
    pub name: String,
    pub variables: Vec<Variable>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(FromRow)]
struct Row {
    id: String,
    name: String,
    variables: String,
    created_at: i64,
    updated_at: i64,
}

impl TryFrom<Row> for Environment {
    type Error = AppError;
    fn try_from(r: Row) -> AppResult<Self> {
        let variables = serde_json::from_str(&r.variables)
            .map_err(|e| AppError::Database(format!("corrupt environment {}: {e}", r.id)))?;
        Ok(Environment {
            id: r.id,
            name: r.name,
            variables,
            created_at: r.created_at,
            updated_at: r.updated_at,
        })
    }
}

/// Checks variables: ids present and unique, size bounded.
pub fn validate_variables(vars: &[Variable]) -> AppResult<()> {
    if vars.len() > MAX_VARIABLES {
        return Err(AppError::InvalidInput(format!(
            "An environment can hold at most {MAX_VARIABLES} variables."
        )));
    }
    let mut seen = std::collections::HashSet::new();
    for v in vars {
        if v.id.is_empty() || v.id.len() > 64 || !seen.insert(v.id.as_str()) {
            return Err(AppError::InvalidInput("Invalid variable id.".into()));
        }
        if v.key.contains("{{") || v.key.contains("}}") {
            return Err(AppError::InvalidInput(format!(
                "Variable names cannot contain braces: \"{}\".",
                v.key
            )));
        }
    }
    Ok(())
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<Environment>> {
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT id, name, variables, created_at, updated_at FROM environments ORDER BY name COLLATE NOCASE, created_at",
    )
    .fetch_all(pool)
    .await?;
    rows.into_iter().map(TryInto::try_into).collect()
}

pub async fn get(pool: &SqlitePool, id: &str) -> AppResult<Environment> {
    let row: Option<Row> = sqlx::query_as(
        "SELECT id, name, variables, created_at, updated_at FROM environments WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    row.ok_or_else(|| not_found("The environment"))?.try_into()
}

pub async fn create(
    pool: &SqlitePool,
    name: &str,
    variables: &[Variable],
) -> AppResult<Environment> {
    let name = clean_name(name)?;
    validate_variables(variables)?;
    let json = encode(variables)?;
    let id = new_id();
    let now = now_ms();
    sqlx::query(
        "INSERT INTO environments (id, name, variables, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&name)
    .bind(json)
    .bind(now)
    .bind(now)
    .execute(pool)
    .await?;
    get(pool, &id).await
}

pub async fn update(
    pool: &SqlitePool,
    id: &str,
    name: &str,
    variables: &[Variable],
) -> AppResult<Environment> {
    let name = clean_name(name)?;
    validate_variables(variables)?;
    let r =
        sqlx::query("UPDATE environments SET name = ?, variables = ?, updated_at = ? WHERE id = ?")
            .bind(&name)
            .bind(encode(variables)?)
            .bind(now_ms())
            .bind(id)
            .execute(pool)
            .await?;
    expect_changed(r, "The environment")?;
    get(pool, id).await
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let r = sqlx::query("DELETE FROM environments WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    expect_changed(r, "The environment")
}

fn encode(vars: &[Variable]) -> AppResult<String> {
    serde_json::to_string(vars)
        .map_err(|e| AppError::Database(format!("could not encode variables: {e}")))
}
