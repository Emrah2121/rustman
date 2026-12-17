use tauri::State;

use crate::db::environments::{self as repo, Environment, Variable};
use crate::db::{settings, Db, SettingsState};
use crate::secrets::Secrets;
use crate::vault;
use crate::AppResult;

fn with_secrets(secrets: &Secrets, mut env: Environment) -> Environment {
    vault::fill_variable_secrets(secrets, &mut env);
    env
}

#[tauri::command]
pub async fn list_environments(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
) -> AppResult<Vec<Environment>> {
    Ok(repo::list(&db.0)
        .await?
        .into_iter()
        .map(|e| with_secrets(&secrets, e))
        .collect())
}

#[tauri::command]
pub async fn create_environment(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    name: String,
    variables: Option<Vec<Variable>>,
) -> AppResult<Environment> {
    let original = variables.unwrap_or_default();
    repo::validate_variables(&original)?;
    // Insert without secret values first, so the id is known for the store.
    let mut blank = original.clone();
    for v in blank.iter_mut().filter(|v| v.secret) {
        v.value.clear();
    }
    let env = repo::create(&db.0, &name, &blank).await?;
    let mut to_store = original;
    if let Err(e) = vault::store_variable_secrets(&secrets, &env.id, &[], &mut to_store) {
        let _ = repo::delete(&db.0, &env.id).await;
        return Err(e);
    }
    Ok(with_secrets(&secrets, env))
}

#[tauri::command]
pub async fn update_environment(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
    name: String,
    variables: Vec<Variable>,
) -> AppResult<Environment> {
    repo::validate_variables(&variables)?;
    let previous = repo::get(&db.0, &id).await?;
    let mut variables = variables;
    vault::store_variable_secrets(&secrets, &id, &previous.variables, &mut variables)?;
    let env = repo::update(&db.0, &id, &name, &variables).await?;
    Ok(with_secrets(&secrets, env))
}

#[tauri::command]
pub async fn delete_environment(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    settings_state: State<'_, SettingsState>,
    id: String,
) -> AppResult<()> {
    let env = repo::get(&db.0, &id).await?;
    repo::delete(&db.0, &id).await?;
    vault::delete_variable_secrets(&secrets, &env);
    let mut current = settings_state.get();
    if current.active_environment_id.as_deref() == Some(id.as_str()) {
        current.active_environment_id = None;
        settings::save(&db.0, &current).await?;
        settings_state.set(current);
    }
    Ok(())
}

#[tauri::command]
pub async fn duplicate_environment(
    db: State<'_, Db>,
    secrets: State<'_, Secrets>,
    id: String,
) -> AppResult<Environment> {
    let mut source = repo::get(&db.0, &id).await?;
    vault::fill_variable_secrets(&secrets, &mut source);
    let mut name = format!("{} copy", source.name);
    if name.chars().count() > crate::db::models::MAX_NAME_LEN {
        name = source.name.clone();
    }
    create_environment(db, secrets, name, Some(source.variables)).await
}
