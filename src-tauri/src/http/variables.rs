//! `{{name}}` variable substitution.
//!
//! Variables are replaced in a single pass: a value that itself contains
//! `{{...}}` is inserted literally and not expanded again, so values cannot
//! recurse. Names starting with `$` are built-in dynamic values.

use std::collections::HashMap;

use super::model::{Auth, Body, HttpRequestSpec, KeyValue};
use crate::{AppError, AppResult};

pub type Variables = HashMap<String, String>;

/// Replaces every `{{name}}` in `text`. Unknown names are collected in `missing`
/// and left as they are.
pub fn substitute(text: &str, vars: &Variables, missing: &mut Vec<String>) -> String {
    if !text.contains("{{") {
        return text.to_string();
    }
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find("{{") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        let Some(end) = after.find("}}") else {
            out.push_str(&rest[start..]);
            return out;
        };
        let name = after[..end].trim();
        match lookup(name, vars) {
            Some(value) => out.push_str(&value),
            None => {
                if !name.is_empty() && !missing.iter().any(|m| m == name) {
                    missing.push(name.to_string());
                }
                out.push_str(&rest[start..start + 2 + end + 2]);
            }
        }
        rest = &after[end + 2..];
    }
    out.push_str(rest);
    out
}

fn lookup(name: &str, vars: &Variables) -> Option<String> {
    if let Some(v) = vars.get(name) {
        return Some(v.clone());
    }
    match name {
        "$guid" | "$randomUUID" => Some(uuid::Uuid::new_v4().to_string()),
        "$timestamp" => Some(unix_now().0.to_string()),
        "$isoTimestamp" => {
            let (secs, millis) = unix_now();
            Some(iso_8601(secs, millis))
        }
        "$randomInt" => {
            // 0..=1000, from the random bits of a v4 UUID.
            let n = u32::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..4].try_into().ok()?);
            Some((n % 1001).to_string())
        }
        _ => None,
    }
}

fn unix_now() -> (i64, u32) {
    let d = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    (d.as_secs() as i64, d.subsec_millis())
}

/// Formats a Unix time as `YYYY-MM-DDTHH:MM:SS.sssZ` (UTC).
pub(crate) fn iso_8601(secs: i64, millis: u32) -> String {
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // Civil-from-days (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{millis:03}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

fn sub(s: &mut String, vars: &Variables, missing: &mut Vec<String>) {
    if s.contains("{{") {
        *s = substitute(s, vars, missing);
    }
}

fn sub_rows(rows: &mut [KeyValue], vars: &Variables, missing: &mut Vec<String>) {
    for row in rows.iter_mut().filter(|r| r.is_active()) {
        sub(&mut row.key, vars, missing);
        sub(&mut row.value, vars, missing);
    }
}

/// Applies variables to every user-editable part of a request. Fails with a
/// clear message if a variable is not defined.
pub fn resolve_request(
    spec: &HttpRequestSpec,
    vars: &Variables,
    environment: Option<&str>,
) -> AppResult<HttpRequestSpec> {
    let mut spec = spec.clone();
    let mut missing = Vec::new();
    let m = &mut missing;

    sub(&mut spec.url, vars, m);
    sub_rows(&mut spec.headers, vars, m);
    match &mut spec.auth {
        Auth::None => {}
        Auth::Basic { username, password } => {
            sub(username, vars, m);
            sub(password, vars, m);
        }
        Auth::Bearer { token } => sub(token, vars, m),
        Auth::ApiKey { key, value, .. } => {
            sub(key, vars, m);
            sub(value, vars, m);
        }
    }
    match &mut spec.body {
        Body::None => {}
        Body::Json { text } | Body::Text { text } => sub(text, vars, m),
        Body::FormUrlencoded { fields } | Body::FormData { fields } => sub_rows(fields, vars, m),
        Body::Binary { path } => sub(path, vars, m),
    }

    if missing.is_empty() {
        return Ok(spec);
    }
    let list = missing
        .iter()
        .map(|n| format!("{{{{{n}}}}}"))
        .collect::<Vec<_>>()
        .join(", ");
    let plural = if missing.len() == 1 { "" } else { "s" };
    Err(AppError::InvalidInput(match environment {
        Some(env) => format!("Undefined variable{plural} {list} in environment \"{env}\"."),
        None => {
            format!("Undefined variable{plural} {list}. Select an environment that defines it.")
        }
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vars(pairs: &[(&str, &str)]) -> Variables {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn substitutes_known_and_reports_missing() {
        let v = vars(&[("host", "api.test"), ("id", "7")]);
        let mut missing = Vec::new();
        let out = substitute(
            "https://{{host}}/u/{{ id }}?x={{nope}}&y={{nope}}",
            &v,
            &mut missing,
        );
        assert_eq!(out, "https://api.test/u/7?x={{nope}}&y={{nope}}");
        assert_eq!(missing, vec!["nope"]);
    }

    #[test]
    fn values_are_not_expanded_again() {
        let v = vars(&[("a", "{{b}}"), ("b", "x")]);
        let mut missing = Vec::new();
        assert_eq!(substitute("{{a}}", &v, &mut missing), "{{b}}");
        assert!(missing.is_empty());
    }

    #[test]
    fn unclosed_braces_are_kept() {
        let mut missing = Vec::new();
        assert_eq!(
            substitute("a {{b", &Variables::new(), &mut missing),
            "a {{b"
        );
        assert!(missing.is_empty());
    }

    #[test]
    fn dynamic_variables() {
        let mut missing = Vec::new();
        let guid = substitute("{{$guid}}", &Variables::new(), &mut missing);
        assert!(uuid::Uuid::parse_str(&guid).is_ok());
        let ts: i64 = substitute("{{$timestamp}}", &Variables::new(), &mut missing)
            .parse()
            .unwrap();
        assert!(ts > 1_600_000_000);
        let n: u32 = substitute("{{$randomInt}}", &Variables::new(), &mut missing)
            .parse()
            .unwrap();
        assert!(n <= 1000);
        assert!(missing.is_empty());
    }

    #[test]
    fn iso_timestamp_format() {
        assert_eq!(iso_8601(0, 0), "1970-01-01T00:00:00.000Z");
        assert_eq!(iso_8601(951_782_400, 5), "2000-02-29T00:00:00.005Z");
        assert_eq!(iso_8601(1_798_761_599, 999), "2026-12-31T23:59:59.999Z");
    }

    #[test]
    fn resolves_whole_request() {
        let spec: HttpRequestSpec = serde_json::from_value(serde_json::json!({
            "method": "POST",
            "url": "{{base}}/items",
            "headers": [{"key": "X-Env", "value": "{{env}}"}, {"key": "Off", "value": "{{zzz}}", "enabled": false}],
            "auth": {"type": "bearer", "token": "{{token}}"},
            "body": {"mode": "json", "text": "{\"env\": \"{{env}}\"}"}
        }))
        .unwrap();
        let v = vars(&[("base", "https://x.test"), ("env", "dev"), ("token", "t0k")]);
        let r = resolve_request(&spec, &v, Some("Dev")).unwrap();
        assert_eq!(r.url, "https://x.test/items");
        assert_eq!(r.headers[0].value, "dev");
        // Disabled rows are not resolved and do not cause errors.
        assert_eq!(r.headers[1].value, "{{zzz}}");
        assert_eq!(
            r.auth,
            Auth::Bearer {
                token: "t0k".into()
            }
        );
        assert_eq!(
            r.body,
            Body::Json {
                text: "{\"env\": \"dev\"}".into()
            }
        );
    }

    #[test]
    fn missing_variable_error_names_it() {
        let spec: HttpRequestSpec =
            serde_json::from_value(serde_json::json!({"method": "GET", "url": "{{base}}/a"}))
                .unwrap();
        let err = resolve_request(&spec, &Variables::new(), None)
            .unwrap_err()
            .to_string();
        assert!(err.contains("{{base}}"), "{err}");
        assert!(err.contains("Select an environment"), "{err}");
        let err = resolve_request(&spec, &Variables::new(), Some("Prod"))
            .unwrap_err()
            .to_string();
        assert!(err.contains("\"Prod\""), "{err}");
    }
}
