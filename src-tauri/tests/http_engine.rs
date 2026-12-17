//! Integration tests for the HTTP engine against a local mock server.
//! No external network access is needed.

use std::net::SocketAddr;
use std::time::Duration;

use rustman_lib::http::{
    execute, execute_with_body, Auth, Body, FieldKind, HttpClients, HttpRequestSpec, KeyValue,
    RequestOptions, ResponseBody,
};
use rustman_lib::AppError;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

/// Minimal HTTP/1.1 server with a few fixed routes. Each connection serves one
/// request and is then closed.
async fn start_server() -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        loop {
            let Ok((stream, _)) = listener.accept().await else {
                break;
            };
            tokio::spawn(handle(stream));
        }
    });
    addr
}

async fn read_request(stream: &mut TcpStream) -> String {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        let n = stream.read(&mut chunk).await.unwrap();
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&chunk[..n]);
        if let Some(end) = find(&buf, b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&buf[..end]).to_ascii_lowercase();
            let len = head
                .lines()
                .find_map(|l| l.strip_prefix("content-length:"))
                .and_then(|v| v.trim().parse::<usize>().ok())
                .unwrap_or(0);
            while buf.len() < end + 4 + len {
                let n = stream.read(&mut chunk).await.unwrap();
                if n == 0 {
                    break;
                }
                buf.extend_from_slice(&chunk[..n]);
            }
            break;
        }
    }
    String::from_utf8_lossy(&buf).into_owned()
}

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

async fn respond(stream: &mut TcpStream, status: &str, headers: &[(&str, &str)], body: &[u8]) {
    let mut head = format!(
        "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n",
        body.len()
    );
    for (k, v) in headers {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).await.unwrap();
    stream.write_all(body).await.unwrap();
    let _ = stream.shutdown().await;
}

async fn handle(mut stream: TcpStream) {
    let request = read_request(&mut stream).await;
    let path = request.split_whitespace().nth(1).unwrap_or("/").to_string();
    let route = path.split('?').next().unwrap_or("/");
    match route {
        "/echo" => {
            respond(
                &mut stream,
                "200 OK",
                &[("Content-Type", "text/plain")],
                request.as_bytes(),
            )
            .await
        }
        "/json" => {
            respond(
                &mut stream,
                "200 OK",
                &[("Content-Type", "application/json")],
                br#"{"id":1,"tags":["a","b"]}"#,
            )
            .await
        }
        "/redirect" => respond(&mut stream, "302 Found", &[("Location", "/echo")], b"").await,
        "/slow" => {
            tokio::time::sleep(Duration::from_secs(3)).await;
            respond(&mut stream, "200 OK", &[], b"late").await
        }
        "/binary" => {
            respond(
                &mut stream,
                "200 OK",
                &[("Content-Type", "image/png")],
                &[0x89, b'P', b'N', b'G', 0, 0, 1],
            )
            .await
        }
        "/cookies" => {
            respond(
                &mut stream,
                "200 OK",
                &[
                    ("Set-Cookie", "a=1; Path=/; HttpOnly"),
                    ("Set-Cookie", "b=2; Secure"),
                ],
                b"",
            )
            .await
        }
        _ => {
            respond(
                &mut stream,
                "404 Not Found",
                &[("Content-Type", "text/plain")],
                b"missing",
            )
            .await
        }
    }
}

fn spec(method: &str, url: String) -> HttpRequestSpec {
    HttpRequestSpec {
        method: method.into(),
        url,
        headers: vec![],
        auth: Auth::None,
        body: Body::None,
        options: RequestOptions::default(),
    }
}

fn text(body: &ResponseBody) -> &str {
    match body {
        ResponseBody::Text { text, .. } => text,
        other => panic!("expected text body, got {other:?}"),
    }
}

#[tokio::test]
async fn sends_method_query_headers_auth_and_body() {
    let addr = start_server().await;
    let clients = HttpClients::default();
    let mut s = spec("POST", format!("http://{addr}/echo?page=2&q=a%20b"));
    s.headers = vec![KeyValue::new("X-Trace", "abc")];
    s.auth = Auth::Bearer {
        token: "tok".into(),
    };
    s.body = Body::Json {
        text: r#"{"name":"rustman"}"#.into(),
    };

    let res = execute(&clients, &s).await.unwrap();
    assert_eq!(res.status, 200);
    let echoed = text(&res.body).to_ascii_lowercase();
    assert!(
        echoed.starts_with("post /echo?page=2&q=a%20b http/1.1"),
        "{echoed}"
    );
    assert!(echoed.contains("x-trace: abc"));
    assert!(echoed.contains("authorization: bearer tok"));
    assert!(echoed.contains("content-type: application/json"));
    assert!(echoed.contains("user-agent: rustman/"));
    assert!(echoed.ends_with(r#"{"name":"rustman"}"#));
    assert!(res.timing.total_ms >= res.timing.headers_ms);
    assert_eq!(res.size.body_bytes as usize, text(&res.body).len());
}

#[tokio::test]
async fn pretty_prints_json_responses() {
    let addr = start_server().await;
    let res = execute(
        &HttpClients::default(),
        &spec("GET", format!("http://{addr}/json")),
    )
    .await
    .unwrap();
    assert_eq!(res.content_type.as_deref(), Some("application/json"));
    match res.body {
        ResponseBody::Text {
            pretty: Some(p), ..
        } => assert!(p.contains("\n  \"tags\": [\n")),
        other => panic!("{other:?}"),
    }
}

#[tokio::test]
async fn reports_error_status_codes_as_responses() {
    let addr = start_server().await;
    let res = execute(
        &HttpClients::default(),
        &spec("GET", format!("http://{addr}/nope")),
    )
    .await
    .unwrap();
    assert_eq!(res.status, 404);
    assert_eq!(res.status_text, "Not Found");
}

#[tokio::test]
async fn follows_redirects_only_when_enabled() {
    let addr = start_server().await;
    let clients = HttpClients::default();

    let res = execute(&clients, &spec("GET", format!("http://{addr}/redirect")))
        .await
        .unwrap();
    assert_eq!(res.status, 200);
    assert!(res.url.ends_with("/echo"));

    let mut s = spec("GET", format!("http://{addr}/redirect"));
    s.options.follow_redirects = false;
    let res = execute(&clients, &s).await.unwrap();
    assert_eq!(res.status, 302);
    assert!(res
        .headers
        .iter()
        .any(|h| h.name == "location" && h.value == "/echo"));
}

#[tokio::test]
async fn times_out() {
    let addr = start_server().await;
    let mut s = spec("GET", format!("http://{addr}/slow"));
    s.options.timeout_ms = 300;
    let err = execute(&HttpClients::default(), &s).await.unwrap_err();
    assert!(matches!(err, AppError::Timeout(_)), "{err:?}");
}

#[tokio::test]
async fn detects_binary_bodies() {
    let addr = start_server().await;
    let res = execute(
        &HttpClients::default(),
        &spec("GET", format!("http://{addr}/binary")),
    )
    .await
    .unwrap();
    assert_eq!(res.body, ResponseBody::Binary { truncated: false });
    assert_eq!(res.size.body_bytes, 7);
}

#[tokio::test]
async fn parses_cookies_and_head_requests() {
    let addr = start_server().await;
    let res = execute(
        &HttpClients::default(),
        &spec("GET", format!("http://{addr}/cookies")),
    )
    .await
    .unwrap();
    assert_eq!(res.cookies.len(), 2);
    assert!(res.cookies[0].http_only);
    assert!(res.cookies[1].secure);

    let res = execute(
        &HttpClients::default(),
        &spec("HEAD", format!("http://{addr}/json")),
    )
    .await
    .unwrap();
    assert_eq!(res.status, 200);
    assert_eq!(res.body, ResponseBody::Empty);
}

#[tokio::test]
async fn reports_connection_errors_without_leaking_the_url() {
    // Bind and drop a listener to get a port that refuses connections.
    let addr = TcpListener::bind("127.0.0.1:0")
        .await
        .unwrap()
        .local_addr()
        .unwrap();
    let s = spec("GET", format!("http://{addr}/x?api_key=SECRET"));
    let err = execute(&HttpClients::default(), &s).await.unwrap_err();
    assert!(matches!(err, AppError::Connection(_)), "{err:?}");
    assert!(!err.to_string().contains("SECRET"));
}

#[tokio::test]
async fn sends_urlencoded_forms() {
    let addr = start_server().await;
    let mut s = spec("POST", format!("http://{addr}/echo"));
    s.body = Body::FormUrlencoded {
        fields: vec![KeyValue::new("a", "1 2"), KeyValue::new("b", "&")],
    };
    let res = execute(&HttpClients::default(), &s).await.unwrap();
    assert!(text(&res.body).ends_with("a=1+2&b=%26"));
}

fn temp_file(name: &str, contents: &[u8]) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("rustman-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join(name);
    std::fs::write(&path, contents).unwrap();
    path
}

#[tokio::test]
async fn uploads_files_in_multipart_forms() {
    let addr = start_server().await;
    let path = temp_file("upload.json", br#"{"file":true}"#);
    let mut s = spec("POST", format!("http://{addr}/echo"));
    s.body = Body::FormData {
        fields: vec![
            KeyValue::new("note", "hello"),
            KeyValue {
                kind: FieldKind::File,
                ..KeyValue::new("doc", path.to_string_lossy())
            },
        ],
    };
    let res = execute(&HttpClients::default(), &s).await.unwrap();
    let echoed = text(&res.body);
    assert!(
        echoed.contains("multipart/form-data; boundary="),
        "{echoed}"
    );
    assert!(echoed.contains("name=\"note\"\r\n\r\nhello"), "{echoed}");
    assert!(
        echoed.contains("name=\"doc\"; filename=\"upload.json\""),
        "{echoed}"
    );
    assert!(
        echoed
            .to_ascii_lowercase()
            .contains("content-type: application/json\r\n\r\n{\"file\":true}"),
        "{echoed}"
    );
}

#[tokio::test]
async fn sends_binary_file_bodies_with_length() {
    let addr = start_server().await;
    let path = temp_file("blob.bin", &[1, 2, 3, 4, 5]);
    let mut s = spec("PUT", format!("http://{addr}/echo"));
    s.body = Body::Binary {
        path: path.to_string_lossy().into_owned(),
    };
    let (res, raw) = execute_with_body(&HttpClients::default(), &s)
        .await
        .unwrap();
    let head = String::from_utf8_lossy(&raw).to_ascii_lowercase();
    assert!(head.contains("content-length: 5"), "{head}");
    assert!(
        head.contains("content-type: application/octet-stream"),
        "{head}"
    );
    assert!(raw.ends_with(&[1, 2, 3, 4, 5]));
    assert_eq!(res.size.body_bytes, raw.len() as u64);
}

#[tokio::test]
async fn missing_upload_file_is_reported() {
    let mut s = spec("POST", "http://127.0.0.1:9/echo".into());
    s.body = Body::Binary {
        path: "definitely/not/here.bin".into(),
    };
    let err = execute(&HttpClients::default(), &s).await.unwrap_err();
    assert!(matches!(err, AppError::InvalidInput(_)), "{err:?}");
    assert!(err.to_string().contains("Cannot read file"), "{err}");
}
