//! JSON pretty-printing that only changes whitespace.
//!
//! Parsing into `serde_json::Value` would reorder keys and lose precision on
//! large numbers; this formatter keeps the document byte-for-byte except for
//! indentation and line breaks.

/// Returns a pretty-printed copy of `input`, or `None` if it is not valid JSON.
pub fn pretty_print(input: &str) -> Option<String> {
    serde_json::from_str::<serde::de::IgnoredAny>(input).ok()?;
    Some(reformat(input))
}

fn reformat(input: &str) -> String {
    const INDENT: &str = "  ";
    let mut out = String::with_capacity(input.len() + input.len() / 4);
    let mut depth = 0usize;
    let mut in_string = false;
    let mut escaped = false;
    let mut chars = input.chars().peekable();

    let newline = |out: &mut String, depth: usize| {
        out.push('\n');
        for _ in 0..depth {
            out.push_str(INDENT);
        }
    };

    while let Some(c) = chars.next() {
        if in_string {
            out.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_string = false;
            }
            continue;
        }
        match c {
            '"' => {
                in_string = true;
                out.push(c);
            }
            '{' | '[' => {
                out.push(c);
                // Keep empty containers on one line: `{}` / `[]`.
                while chars.peek().is_some_and(|n| n.is_whitespace()) {
                    chars.next();
                }
                if matches!(chars.peek(), Some('}') | Some(']')) {
                    out.push(chars.next().unwrap_or_default());
                } else {
                    depth += 1;
                    newline(&mut out, depth);
                }
            }
            '}' | ']' => {
                depth = depth.saturating_sub(1);
                newline(&mut out, depth);
                out.push(c);
            }
            ',' => {
                out.push(c);
                newline(&mut out, depth);
            }
            ':' => out.push_str(": "),
            c if c.is_whitespace() => {}
            c => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_nested_documents() {
        let out = pretty_print(r#"{"a":1,"b":[true,null,{"c":"x"}],"d":{}}"#).unwrap();
        assert_eq!(
            out,
            "{\n  \"a\": 1,\n  \"b\": [\n    true,\n    null,\n    {\n      \"c\": \"x\"\n    }\n  ],\n  \"d\": {}\n}"
        );
    }

    #[test]
    fn preserves_strings_key_order_and_big_numbers() {
        let input = r#"{"z":"a, b: {c}","a":12345678901234567890123,"s":"q\"uote"}"#;
        let out = pretty_print(input).unwrap();
        assert!(out.contains("\"a, b: {c}\""));
        assert!(out.contains("12345678901234567890123"));
        assert!(out.contains(r#""q\"uote""#));
        assert!(out.find("\"z\"").unwrap() < out.find("\"a\"").unwrap());
    }

    #[test]
    fn rejects_invalid_json() {
        assert!(pretty_print("{not json").is_none());
        assert!(pretty_print("").is_none());
    }

    #[test]
    fn handles_empty_arrays_with_whitespace() {
        assert_eq!(pretty_print("[ ]").unwrap(), "[]");
    }
}
