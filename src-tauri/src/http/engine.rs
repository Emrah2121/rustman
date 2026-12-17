use std::error::Error as _;
use std::time::{Duration, Instant};

use reqwest::header::{HeaderMap, HeaderName, HeaderValue, CONTENT_TYPE, SET_COOKIE};
use reqwest::{Method, Url};

use super::client::HttpClients;
use super::cookies::parse_set_cookie;
use super::json::pretty_print;
use super::model::*;
use crate::{AppError, AppResult};

/// Validates and normalises a user-entered URL.
///
/// A missing scheme defaults to `http://`, like most API clients. Only `http`
/// and `https` are allowed.
pub fn normalize_url(raw: &str) -> AppResult<Url> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err(AppError::InvalidInput(
            "Enter a URL to send the request to.".into(),
        ));
    }
    if let Some(start) = raw.find("{{") {
        let name: String = raw[start + 2..]
            .split("}}")
            .next()
            .unwrap_or("")
            .to_string();
        return Err(AppError::InvalidInput(format!(
            "The URL contains the unresolved variable {{{{{name}}}}}."
        )));
    }
    let with_scheme = if raw.contains("://") {
        raw.to_string()
    } else {
        format!("http://{raw}")
    };
    let url = Url::parse(&with_scheme)
        .map_err(|e| AppError::InvalidInput(format!("Invalid URL: {e}.")))?;
    match url.scheme() {
        "http" | "https" => {}
        other => {
            return Err(AppError::InvalidInput(format!(
                "Unsupported URL scheme \"{other}\". Use http or https."
            )))
        }
    }
    if url.host_str().is_none_or(str::is_empty) {
        return Err(AppError::InvalidInput("The URL has no host.".into()));
    }
    Ok(url)
}

fn parse_method(method: &str) -> AppResult<Method> {
    let upper = method.trim().to_ascii_uppercase();
    Method::from_bytes(upper.as_bytes())
        .map_err(|_| AppError::InvalidInput(format!("Invalid HTTP method \"{method}\".")))
}

fn build_headers(rows: &[KeyValue]) -> AppResult<HeaderMap> {
    let mut map = HeaderMap::new();
    for row in rows.iter().filter(|r| r.is_active()) {
        let name = HeaderName::from_bytes(row.key.trim().as_bytes())
            .map_err(|_| AppError::InvalidInput(format!("Invalid header name \"{}\".", row.key)))?;
        let value = HeaderValue::from_str(&row.value).map_err(|_| {
            AppError::InvalidInput(format!("Invalid value for header \"{}\".", row.key.trim()))
        })?;
        map.append(name, value);
    }
    Ok(map)
}

/// Content type for an uploaded file, from its extension.
pub fn guess_mime(path: &std::path::Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "json" => "application/json",
        "xml" => "application/xml",
        "txt" | "log" => "text/plain",
        "csv" => "text/csv",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "js" | "mjs" => "text/javascript",
        "yaml" | "yml" => "application/yaml",
        "pdf" => "application/pdf",
        "zip" => "application/zip",
        "gz" => "application/gzip",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "mp3" => "audio/mpeg",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

/// Opens a file to upload and returns it as a streaming body with its length,
/// so large files are never loaded into memory.
fn file_body(raw_path: &str) -> AppResult<(reqwest::Body, u64, std::path::PathBuf)> {
    let path = std::path::PathBuf::from(raw_path.trim());
    if raw_path.trim().is_empty() {
        return Err(AppError::InvalidInput("Choose a file to upload.".into()));
    }
    let file = std::fs::File::open(&path).map_err(|e| {
        AppError::InvalidInput(format!("Cannot read file \"{}\": {e}.", path.display()))
    })?;
    let meta = file.metadata()?;
    if !meta.is_file() {
        return Err(AppError::InvalidInput(format!(
            "\"{}\" is not a file.",
            path.display()
        )));
    }
    let stream = tokio_util::io::ReaderStream::new(tokio::fs::File::from_std(file));
    Ok((reqwest::Body::wrap_stream(stream), meta.len(), path))
}

/// Builds a request without sending it. Kept separate so request construction
/// can be tested without network access.
pub fn build_request(
    client: &reqwest::Client,
    spec: &HttpRequestSpec,
) -> AppResult<reqwest::RequestBuilder> {
    let method = parse_method(&spec.method)?;
    let mut url = normalize_url(&spec.url)?;
    let mut headers = build_headers(&spec.headers)?;

    if let Auth::ApiKey {
        key,
        value,
        add_to: ApiKeyLocation::Query,
    } = &spec.auth
    {
        if !key.trim().is_empty() {
            url.query_pairs_mut().append_pair(key.trim(), value);
        }
    }

    // Set a Content-Type for raw bodies unless the user already chose one.
    let default_content_type = match &spec.body {
        Body::Json { .. } => Some("application/json"),
        Body::Text { .. } => Some("text/plain; charset=utf-8"),
        Body::FormUrlencoded { .. } => Some("application/x-www-form-urlencoded"),
        Body::Binary { path } => Some(guess_mime(std::path::Path::new(path.trim()))),
        _ => None,
    };
    if let Some(ct) = default_content_type {
        if !headers.contains_key(CONTENT_TYPE) {
            headers.insert(CONTENT_TYPE, HeaderValue::from_static(ct));
        }
    }

    let timeout = Duration::from_millis(spec.options.timeout_ms.max(1));
    let mut req = client.request(method, url).timeout(timeout);

    match &spec.auth {
        Auth::None => {}
        Auth::Basic { username, password } => req = req.basic_auth(username, Some(password)),
        Auth::Bearer { token } => {
            if !token.trim().is_empty() {
                req = req.bearer_auth(token.trim());
            }
        }
        Auth::ApiKey {
            key,
            value,
            add_to: ApiKeyLocation::Header,
        } => {
            if !key.trim().is_empty() {
                let name = HeaderName::from_bytes(key.trim().as_bytes()).map_err(|_| {
                    AppError::InvalidInput(format!("Invalid API key header name \"{key}\"."))
                })?;
                let value = HeaderValue::from_str(value)
                    .map_err(|_| AppError::InvalidInput("Invalid API key value.".into()))?;
                headers.insert(name, value);
            }
        }
        Auth::ApiKey { .. } => {} // query variant handled above
    }

    req = req.headers(headers);

    req = match &spec.body {
        Body::None => req,
        Body::Json { text } | Body::Text { text } => req.body(text.clone()),
        Body::FormUrlencoded { fields } => {
            let mut ser = url::form_urlencoded::Serializer::new(String::new());
            for f in fields.iter().filter(|f| f.is_active()) {
                ser.append_pair(&f.key, &f.value);
            }
            req.body(ser.finish())
        }
        Body::FormData { fields } => {
            let mut form = reqwest::multipart::Form::new();
            for f in fields.iter().filter(|f| f.is_active()) {
                form = match f.kind {
                    FieldKind::Text => form.text(f.key.clone(), f.value.clone()),
                    FieldKind::File => {
                        let (body, len, path) = file_body(&f.value)?;
                        let name = path
                            .file_name()
                            .map(|n| n.to_string_lossy().into_owned())
                            .unwrap_or_else(|| "file".into());
                        let part = reqwest::multipart::Part::stream_with_length(body, len)
                            .file_name(name)
                            .mime_str(guess_mime(&path))
                            .map_err(|e| AppError::InvalidInput(e.to_string()))?;
                        form.part(f.key.clone(), part)
                    }
                };
            }
            req.multipart(form)
        }
        Body::Binary { path } => {
            let (body, len, _) = file_body(path)?;
            req.header(reqwest::header::CONTENT_LENGTH, len).body(body)
        }
    };

    Ok(req)
}

/// Sends the request and reads the response.
pub async fn execute(clients: &HttpClients, spec: &HttpRequestSpec) -> AppResult<HttpResponseData> {
    execute_with_body(clients, spec).await.map(|(data, _)| data)
}

/// Like [`execute`], but also returns the raw (decoded) body bytes, e.g. for
/// saving the response to a file.
pub async fn execute_with_body(
    clients: &HttpClients,
    spec: &HttpRequestSpec,
) -> AppResult<(HttpResponseData, Vec<u8>)> {
    let client = clients.get(spec.options.follow_redirects)?;
    let request = build_request(client, spec)?;

    let started = Instant::now();
    let mut response = request.send().await.map_err(map_reqwest_error)?;
    let headers_ms = elapsed_ms(started);

    let status = response.status();
    let http_version = format!("{:?}", response.version());
    let final_url = response.url().to_string();
    let content_type = response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    let mut headers_bytes = 0u64;
    let mut headers = Vec::with_capacity(response.headers().len());
    let mut cookies = Vec::new();
    for (name, value) in response.headers() {
        let value = String::from_utf8_lossy(value.as_bytes()).into_owned();
        headers_bytes += (name.as_str().len() + value.len() + 4) as u64; // ": " + CRLF
        if name == SET_COOKIE {
            cookies.extend(parse_set_cookie(&value));
        }
        headers.push(HeaderPair {
            name: name.as_str().to_string(),
            value,
        });
    }

    // Read the body in chunks so oversized responses can be cut off without
    // buffering them completely.
    let mut body = Vec::new();
    let mut body_bytes = 0u64;
    let mut truncated = false;
    while let Some(chunk) = response.chunk().await.map_err(map_reqwest_error)? {
        body_bytes += chunk.len() as u64;
        let room = MAX_BODY_BYTES.saturating_sub(body.len());
        if chunk.len() > room {
            body.extend_from_slice(&chunk[..room]);
            truncated = true;
            break;
        }
        body.extend_from_slice(&chunk);
    }
    drop(response);
    let total_ms = elapsed_ms(started);

    let data = HttpResponseData {
        id: String::new(),
        status: status.as_u16(),
        status_text: status.canonical_reason().unwrap_or("").to_string(),
        http_version,
        url: final_url,
        body: classify_body(&body, content_type.as_deref(), truncated),
        content_type,
        headers,
        cookies,
        timing: Timing {
            headers_ms,
            total_ms,
        },
        size: Size {
            headers_bytes,
            body_bytes,
        },
    };
    Ok((data, body))
}

fn elapsed_ms(since: Instant) -> f64 {
    (since.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0
}

/// Decides whether a body can be shown as text and in which language.
pub(crate) fn classify_body(
    bytes: &[u8],
    content_type: Option<&str>,
    truncated: bool,
) -> ResponseBody {
    if bytes.is_empty() {
        return ResponseBody::Empty;
    }
    let ct = content_type.unwrap_or("").to_ascii_lowercase();
    let mime = ct.split(';').next().unwrap_or("").trim();

    let declared_text = mime.starts_with("text/")
        || mime.ends_with("json")
        || mime.ends_with("+json")
        || mime.ends_with("xml")
        || mime.contains("javascript")
        || mime.contains("ecmascript")
        || mime.contains("yaml")
        || mime.contains("graphql")
        || mime == "application/x-www-form-urlencoded";
    let declared_binary = !mime.is_empty() && !declared_text;
    let looks_binary = bytes.iter().take(1024).any(|&b| b == 0);

    if declared_binary || (!declared_text && looks_binary) {
        return ResponseBody::Binary { truncated };
    }
    let text = match std::str::from_utf8(bytes) {
        Ok(text) => text.to_string(),
        Err(_) if declared_text => String::from_utf8_lossy(bytes).into_owned(),
        Err(_) => return ResponseBody::Binary { truncated },
    };

    let trimmed = text.trim_start();
    let language = if mime.contains("json") {
        BodyLanguage::Json
    } else if mime.contains("html") {
        BodyLanguage::Html
    } else if mime.contains("xml") {
        BodyLanguage::Xml
    } else if mime.is_empty() && (trimmed.starts_with('{') || trimmed.starts_with('[')) {
        BodyLanguage::Json
    } else if mime.is_empty() && trimmed.starts_with('<') {
        BodyLanguage::Html
    } else {
        BodyLanguage::Text
    };

    let pretty = match language {
        BodyLanguage::Json if !truncated => pretty_print(&text),
        _ => None,
    };
    ResponseBody::Text {
        text,
        pretty,
        language,
        truncated,
    }
}

/// Maps reqwest errors to user-facing categories. The request URL is removed
/// from messages because it can contain credentials (e.g. API keys in queries).
fn map_reqwest_error(err: reqwest::Error) -> AppError {
    let err = err.without_url();
    let mut message = err.to_string();
    let mut source = err.source();
    while let Some(s) = source {
        let text = s.to_string();
        if !message.contains(&text) {
            message.push_str(": ");
            message.push_str(&text);
        }
        source = s.source();
    }
    let lower = message.to_ascii_lowercase();

    if err.is_timeout() {
        AppError::Timeout("The request timed out.".into())
    } else if err.is_redirect() {
        AppError::Http(format!("Too many redirects: {message}"))
    } else if lower.contains("certificate") || lower.contains("tls") || lower.contains("handshake")
    {
        AppError::Tls(message)
    } else if err.is_connect() {
        AppError::Connection(message)
    } else if err.is_builder() {
        AppError::InvalidInput(message)
    } else {
        AppError::Http(message)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spec(method: &str, url: &str) -> HttpRequestSpec {
        HttpRequestSpec {
            method: method.into(),
            url: url.into(),
            headers: vec![],
            auth: Auth::None,
            body: Body::None,
            options: RequestOptions::default(),
        }
    }

    fn build(spec: &HttpRequestSpec) -> reqwest::Request {
        let client = reqwest::Client::new();
        build_request(&client, spec).unwrap().build().unwrap()
    }

    #[test]
    fn normalizes_urls() {
        assert_eq!(
            normalize_url("example.test/a").unwrap().as_str(),
            "http://example.test/a"
        );
        assert_eq!(
            normalize_url("  https://x.test  ").unwrap().as_str(),
            "https://x.test/"
        );
        assert!(matches!(normalize_url(""), Err(AppError::InvalidInput(_))));
        assert!(matches!(
            normalize_url("ftp://x.test"),
            Err(AppError::InvalidInput(_))
        ));
        assert!(matches!(
            normalize_url("http://"),
            Err(AppError::InvalidInput(_))
        ));
    }

    #[test]
    fn reports_unresolved_variables() {
        let err = normalize_url("{{BASE_URL}}/users").unwrap_err();
        assert!(err.to_string().contains("{{BASE_URL}}"), "{err}");
    }

    #[test]
    fn builds_method_url_and_query() {
        for m in [
            "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "get",
        ] {
            let req = build(&spec(m, "https://api.test/users?page=1&q=a%20b"));
            assert_eq!(req.method().as_str(), m.to_ascii_uppercase());
            assert_eq!(req.url().query(), Some("page=1&q=a%20b"));
        }
        assert!(matches!(
            build_request(
                &reqwest::Client::new(),
                &spec("BAD METHOD", "https://x.test")
            ),
            Err(AppError::InvalidInput(_))
        ));
    }

    #[test]
    fn skips_disabled_and_empty_headers() {
        let mut s = spec("GET", "https://x.test");
        s.headers = vec![
            KeyValue::new("X-One", "1"),
            KeyValue {
                enabled: false,
                ..KeyValue::new("X-Two", "2")
            },
            KeyValue::new("  ", "ignored"),
            KeyValue::new("X-Multi", "a"),
            KeyValue::new("X-Multi", "b"),
        ];
        let req = build(&s);
        assert_eq!(req.headers()["x-one"], "1");
        assert!(req.headers().get("x-two").is_none());
        assert_eq!(req.headers().get_all("x-multi").iter().count(), 2);
    }

    #[test]
    fn rejects_invalid_headers() {
        let mut s = spec("GET", "https://x.test");
        s.headers = vec![KeyValue::new("Bad Header", "x")];
        assert!(matches!(
            build_request(&reqwest::Client::new(), &s),
            Err(AppError::InvalidInput(_))
        ));
    }

    #[test]
    fn applies_basic_and_bearer_auth() {
        let mut s = spec("GET", "https://x.test");
        s.auth = Auth::Basic {
            username: "user".into(),
            password: "pass".into(),
        };
        assert_eq!(build(&s).headers()["authorization"], "Basic dXNlcjpwYXNz");

        s.auth = Auth::Bearer {
            token: " tok123 ".into(),
        };
        assert_eq!(build(&s).headers()["authorization"], "Bearer tok123");
    }

    #[test]
    fn applies_api_key_to_header_or_query() {
        let mut s = spec("GET", "https://x.test/a?b=1");
        s.auth = Auth::ApiKey {
            key: "X-Api-Key".into(),
            value: "secret".into(),
            add_to: ApiKeyLocation::Header,
        };
        assert_eq!(build(&s).headers()["x-api-key"], "secret");

        s.auth = Auth::ApiKey {
            key: "api_key".into(),
            value: "s e".into(),
            add_to: ApiKeyLocation::Query,
        };
        assert_eq!(build(&s).url().query(), Some("b=1&api_key=s+e"));
    }

    #[test]
    fn sets_body_and_default_content_type() {
        let mut s = spec("POST", "https://x.test");
        s.body = Body::Json {
            text: r#"{"a":1}"#.into(),
        };
        let req = build(&s);
        assert_eq!(req.headers()["content-type"], "application/json");
        assert_eq!(req.body().unwrap().as_bytes().unwrap(), br#"{"a":1}"#);

        // A user-supplied Content-Type wins.
        s.headers = vec![KeyValue::new("Content-Type", "application/vnd.api+json")];
        assert_eq!(
            build(&s).headers()["content-type"],
            "application/vnd.api+json"
        );
    }

    #[test]
    fn encodes_urlencoded_forms() {
        let mut s = spec("POST", "https://x.test");
        s.body = Body::FormUrlencoded {
            fields: vec![
                KeyValue::new("name", "Jane Doe"),
                KeyValue::new("q", "a&b=c"),
                KeyValue {
                    enabled: false,
                    ..KeyValue::new("skip", "1")
                },
            ],
        };
        let req = build(&s);
        assert_eq!(
            req.headers()["content-type"],
            "application/x-www-form-urlencoded"
        );
        assert_eq!(
            req.body().unwrap().as_bytes().unwrap(),
            b"name=Jane+Doe&q=a%26b%3Dc"
        );
    }

    #[test]
    fn multipart_sets_boundary_content_type() {
        let mut s = spec("POST", "https://x.test");
        s.body = Body::FormData {
            fields: vec![KeyValue::new("a", "1")],
        };
        let ct = build(&s).headers()["content-type"]
            .to_str()
            .unwrap()
            .to_string();
        assert!(ct.starts_with("multipart/form-data; boundary="), "{ct}");
    }

    #[test]
    fn classifies_bodies() {
        assert_eq!(
            classify_body(&[], Some("application/json"), false),
            ResponseBody::Empty
        );
        match classify_body(
            br#"{"a":1}"#,
            Some("application/json; charset=utf-8"),
            false,
        ) {
            ResponseBody::Text {
                language, pretty, ..
            } => {
                assert_eq!(language, BodyLanguage::Json);
                assert_eq!(pretty.as_deref(), Some("{\n  \"a\": 1\n}"));
            }
            other => panic!("{other:?}"),
        }
        assert_eq!(
            classify_body(&[0x89, b'P', b'N', b'G', 0, 1], Some("image/png"), false),
            ResponseBody::Binary { truncated: false }
        );
        assert_eq!(
            classify_body(&[1, 0, 2], None, false),
            ResponseBody::Binary { truncated: false }
        );
        match classify_body(b"<html></html>", None, false) {
            ResponseBody::Text { language, .. } => assert_eq!(language, BodyLanguage::Html),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn deserializes_frontend_spec() {
        let json = r#"{
            "method": "POST",
            "url": "https://x.test",
            "headers": [{"key": "A", "value": "1", "enabled": true}],
            "auth": {"type": "apikey", "key": "k", "value": "v", "addTo": "query"},
            "body": {"mode": "form-urlencoded", "fields": [{"key": "a", "value": "b"}]},
            "options": {"timeoutMs": 5000, "followRedirects": false}
        }"#;
        let spec: HttpRequestSpec = serde_json::from_str(json).unwrap();
        assert_eq!(
            spec.auth,
            Auth::ApiKey {
                key: "k".into(),
                value: "v".into(),
                add_to: ApiKeyLocation::Query
            }
        );
        assert_eq!(
            spec.options,
            RequestOptions {
                timeout_ms: 5000,
                follow_redirects: false
            }
        );
        assert!(matches!(spec.body, Body::FormUrlencoded { .. }));
    }
}
