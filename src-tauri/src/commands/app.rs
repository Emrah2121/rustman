use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

use crate::AppResult;

/// Static information about the running application.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub tauri_version: &'static str,
    pub platform: &'static str,
    pub arch: &'static str,
    /// Directory where Rustman stores its local data (database, settings).
    pub data_dir: String,
}

#[tauri::command]
pub fn app_info<R: Runtime>(app: AppHandle<R>) -> AppResult<AppInfo> {
    let pkg = app.package_info();
    let data_dir = app.path().app_data_dir()?;
    Ok(AppInfo {
        name: pkg.name.clone(),
        version: pkg.version.to_string(),
        tauri_version: tauri::VERSION,
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        data_dir: data_dir.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_uses_mock_app() {
        let app = tauri::test::mock_app();
        let info = app_info(app.handle().clone()).expect("app info");
        assert!(!info.version.is_empty());
        assert_eq!(info.platform, std::env::consts::OS);
        let json = serde_json::to_value(&info).unwrap();
        assert!(json.get("dataDir").is_some());
    }
}
