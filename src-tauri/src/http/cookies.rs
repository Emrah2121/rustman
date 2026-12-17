use super::model::Cookie;

/// Parses a single `Set-Cookie` header value. Returns `None` if it has no name.
pub fn parse_set_cookie(header: &str) -> Option<Cookie> {
    let mut parts = header.split(';');
    let (name, value) = parts.next()?.split_once('=')?;
    let name = name.trim();
    if name.is_empty() {
        return None;
    }
    let mut cookie = Cookie {
        name: name.to_string(),
        value: value.trim().trim_matches('"').to_string(),
        ..Cookie::default()
    };
    for attr in parts {
        let (key, val) = match attr.split_once('=') {
            Some((k, v)) => (k.trim(), Some(v.trim().to_string())),
            None => (attr.trim(), None),
        };
        match key.to_ascii_lowercase().as_str() {
            "domain" => cookie.domain = val,
            "path" => cookie.path = val,
            "expires" => cookie.expires = val,
            "max-age" => cookie.max_age = val,
            "samesite" => cookie.same_site = val,
            "httponly" => cookie.http_only = true,
            "secure" => cookie.secure = true,
            _ => {}
        }
    }
    Some(cookie)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_attributes() {
        let c = parse_set_cookie(
            "sid=abc123; Path=/; Domain=example.test; Max-Age=3600; HttpOnly; Secure; SameSite=Lax",
        )
        .unwrap();
        assert_eq!(c.name, "sid");
        assert_eq!(c.value, "abc123");
        assert_eq!(c.path.as_deref(), Some("/"));
        assert_eq!(c.domain.as_deref(), Some("example.test"));
        assert_eq!(c.max_age.as_deref(), Some("3600"));
        assert_eq!(c.same_site.as_deref(), Some("Lax"));
        assert!(c.http_only && c.secure);
    }

    #[test]
    fn keeps_equals_signs_in_value() {
        let c = parse_set_cookie("token=a=b==; Expires=Wed, 21 Oct 2026 07:28:00 GMT").unwrap();
        assert_eq!(c.value, "a=b==");
        assert_eq!(c.expires.as_deref(), Some("Wed, 21 Oct 2026 07:28:00 GMT"));
    }

    #[test]
    fn rejects_nameless_cookies() {
        assert!(parse_set_cookie("=value").is_none());
        assert!(parse_set_cookie("novalue").is_none());
    }
}
