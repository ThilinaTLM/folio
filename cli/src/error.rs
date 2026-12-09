//! Exit codes, the one error type, and share-token redaction (docs/architecture/cli.md).
use crate::contract;
use serde_json::Value;

pub const EXIT_OK: i32 = 0;
pub const EXIT_USAGE: i32 = 1;
pub const EXIT_NOT_FOUND: i32 = 2;
pub const EXIT_AUTH: i32 = 3;
pub const EXIT_CONFLICT: i32 = 4;
pub const EXIT_SERVER: i32 = 5;

/// What went wrong: the exit code, a machine-readable code and a message.
#[derive(Debug, Clone)]
pub struct ErrorData {
    pub exit: i32,
    /// The server's error code (`name_conflict`, …) or a client-side one (`usage`, `network`, …).
    pub code: String,
    pub message: String,
    pub details: Option<Value>,
}

/// Boxed, so `Result<T, CliError>` stays small.
#[derive(Debug, Clone)]
pub struct CliError(Box<ErrorData>);

impl std::ops::Deref for CliError {
    type Target = ErrorData;
    fn deref(&self) -> &ErrorData {
        &self.0
    }
}
impl std::ops::DerefMut for CliError {
    fn deref_mut(&mut self) -> &mut ErrorData {
        &mut self.0
    }
}

pub type Result<T> = std::result::Result<T, CliError>;

impl CliError {
    pub fn new(exit: i32, code: impl Into<String>, message: impl Into<String>) -> Self {
        CliError(Box::new(ErrorData {
            exit,
            code: code.into(),
            message: message.into(),
            details: None,
        }))
    }
}

impl std::fmt::Display for CliError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}
impl std::error::Error for CliError {}

impl From<std::io::Error> for CliError {
    fn from(e: std::io::Error) -> Self {
        CliError::new(EXIT_SERVER, "internal", e.to_string())
    }
}
impl From<serde_json::Error> for CliError {
    fn from(e: serde_json::Error) -> Self {
        CliError::new(EXIT_SERVER, "internal", e.to_string())
    }
}

pub fn usage(message: impl Into<String>) -> CliError {
    CliError::new(EXIT_USAGE, "usage", message)
}
pub fn not_found(message: impl Into<String>) -> CliError {
    CliError::new(EXIT_NOT_FOUND, "not_found", message)
}
pub fn conflict(code: &str, message: impl Into<String>) -> CliError {
    CliError::new(EXIT_CONFLICT, code, message)
}
pub fn auth_error(message: impl Into<String>) -> CliError {
    CliError::new(EXIT_AUTH, "unauthorized", message)
}
pub fn forbidden(message: impl Into<String>) -> CliError {
    CliError::new(EXIT_AUTH, "forbidden", message)
}

/// Exit code for a server error code, falling back to the HTTP status for codes this CLI doesn't know.
pub fn exit_for_error(code: Option<&str>, status: u16) -> i32 {
    match code {
        Some("unauthorized" | "invalid_credentials" | "forbidden" | "csrf") => return EXIT_AUTH,
        Some("not_found") => return EXIT_NOT_FOUND,
        Some(
            "bad_request" | "builtin_folder" | "invalid_name" | "kind_mismatch" | "name_conflict"
            | "id_conflict" | "cycle" | "last_admin" | "missing_assets" | "file_too_large"
            | "bundle_too_large",
        ) => return EXIT_CONFLICT,
        Some("rate_limited" | "internal") => return EXIT_SERVER,
        _ => {}
    }
    match status {
        401 | 403 => EXIT_AUTH,
        404 => EXIT_NOT_FOUND,
        400..=499 if status != 429 => EXIT_CONFLICT,
        _ => EXIT_SERVER,
    }
}

fn token_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

/// Replace every `<prefix>[A-Za-z0-9_-]{5,}` in `text` with `f(match)`.
fn replace_tokens(text: &str, prefix: &str, f: impl Fn(&str) -> String) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(i) = rest.find(prefix) {
        let after = i + prefix.len();
        let n = rest.as_bytes()[after..]
            .iter()
            .take_while(|b| token_char(**b))
            .count();
        if n >= 5 {
            out.push_str(&rest[..i]);
            out.push_str(&f(&rest[i..after + n]));
            rest = &rest[after + n..];
        } else {
            out.push_str(&rest[..after]);
            rest = &rest[after..];
        }
    }
    out.push_str(rest);
    out
}

/// `fols_abcd…` for display.
pub fn share_token_prefix(token: &str) -> String {
    let n = contract::get().share_token_prefix.len() + 4;
    let cut: String = token.chars().take(n).collect();
    format!("{cut}…")
}

/// Show only the `fols_xxxx…` prefix of any share token in `text`; API tokens too.
pub fn redact_tokens(text: &str, extra: &[String]) -> String {
    let c = contract::get();
    let mut out = text.to_string();
    for t in extra {
        if t.chars().count() > 8 {
            out = out.replace(t.as_str(), &share_token_prefix(t));
        }
    }
    let out = replace_tokens(&out, &c.share_token_prefix, share_token_prefix);
    replace_tokens(&out, &c.api_token_prefix, |m| {
        let cut: String = m.chars().take(c.api_token_prefix.len() + 4).collect();
        format!("{cut}…")
    })
}
