//! Local checks before an upload: names, size limit and the content of Excalidraw and draw.io files.
use crate::names::{kind_of, name_problem};
use crate::wire::Limits;
use serde_json::Value;

/// UTF-8 text without a leading BOM (what `TextDecoder` returns).
fn decode(bytes: &[u8]) -> String {
    let s = String::from_utf8_lossy(bytes);
    s.strip_prefix('\u{feff}').unwrap_or(&s).to_string()
}

/// Remove every `open … close` span (non-greedy), like a global lazy regex.
fn strip_spans(s: &str, open: &str, close: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find(open) {
        match rest[i + open.len()..].find(close) {
            Some(j) => {
                out.push_str(&rest[..i]);
                rest = &rest[i + open.len() + j + close.len()..];
            }
            None => break,
        }
    }
    out.push_str(rest);
    out
}

/// `<!DOCTYPE …>` (case-insensitive).
fn strip_doctype(s: &str) -> String {
    let lower = s.to_ascii_lowercase();
    let mut out = String::new();
    let mut at = 0;
    while let Some(i) = lower[at..].find("<!doctype") {
        let i = at + i;
        match lower[i..].find('>') {
            Some(j) => {
                out.push_str(&s[at..i]);
                at = i + j + 1;
            }
            None => break,
        }
    }
    out.push_str(&s[at..]);
    out
}

/// Why `bytes` is not a valid file of its kind for Folio, or None. A light check, not a schema validation.
pub fn content_problem(name: &str, bytes: &[u8]) -> Option<String> {
    match kind_of(name).as_str() {
        "excalidraw" => {
            let data: Value = match serde_json::from_str(&decode(bytes)) {
                Ok(v) => v,
                Err(e) => return Some(format!("not valid JSON ({e})")),
            };
            if data.get("type").and_then(Value::as_str) != Some("excalidraw") {
                return Some(
                    "Excalidraw files need \"type\": \"excalidraw\" at the top level".into(),
                );
            }
            if !data.get("elements").is_some_and(Value::is_array) {
                return Some("Excalidraw files need an \"elements\" array".into());
            }
            None
        }
        "drawio" => {
            let text = strip_doctype(&strip_spans(
                &strip_spans(&decode(bytes), "<?", "?>"),
                "<!--",
                "-->",
            ));
            let text = text.trim();
            let tag = ["mxfile", "mxGraphModel"].into_iter().find(|t| {
                text.strip_prefix('<')
                    .and_then(|r| r.strip_prefix(t))
                    .and_then(|r| r.chars().next())
                    .is_some_and(|c| c.is_whitespace() || c == '/' || c == '>')
            });
            let Some(tag) = tag else {
                return Some(
                    "draw.io files must be XML whose root element is <mxfile> or <mxGraphModel>"
                        .into(),
                );
            };
            let self_closing = text.find('>').is_some_and(|i| text[..i].ends_with('/'));
            if !self_closing && !text.contains(&format!("</{tag}>")) {
                return Some(format!("the <{tag}> element is never closed"));
            }
            None
        }
        _ => None,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProblemKind {
    Name,
    Size,
    Content,
}

#[derive(Debug, Clone)]
pub struct Problem {
    pub kind: ProblemKind,
    pub message: String,
}

/// First problem found with uploading `bytes` as `name`, or None.
pub fn upload_problem(
    name: &str,
    bytes: &[u8],
    validate: bool,
    limits: &Limits,
) -> Option<Problem> {
    if let Some(n) = name_problem(name) {
        return Some(Problem {
            kind: ProblemKind::Name,
            message: format!("{n} (\"{name}\")"),
        });
    }
    if bytes.len() as u64 > limits.max_file_bytes {
        return Some(Problem {
            kind: ProblemKind::Size,
            message: format!(
                "{} bytes is over the {} byte file limit",
                bytes.len(),
                limits.max_file_bytes
            ),
        });
    }
    if validate && let Some(c) = content_problem(name, bytes) {
        return Some(Problem {
            kind: ProblemKind::Content,
            message: format!("{name}: {c} (use --no-validate to upload anyway)"),
        });
    }
    None
}
