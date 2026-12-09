//! Ports of `shared/src/names.ts`, `paths.ts`, `kinds.ts` and `ids.ts` (the parts the CLI uses).
use crate::contract;

/// Why a name is invalid, or None if it is fine. Expects an already trimmed name.
pub fn name_problem(name: &str) -> Option<String> {
    if name != name.trim() {
        return Some("Name cannot start or end with whitespace".into());
    }
    if name.is_empty() {
        return Some("Name is required".into());
    }
    if name.contains('/') {
        return Some("Names cannot contain slashes".into());
    }
    if name == "." || name == ".." {
        return Some(format!("\"{name}\" is not a valid name"));
    }
    if name
        .chars()
        .any(|c| c <= '\u{1f}' || ('\u{7f}'..='\u{9f}').contains(&c))
    {
        return Some("Names cannot contain control characters".into());
    }
    // JS counts UTF-16 code units.
    if name.encode_utf16().count() > contract::get().max_name_length {
        return Some("Name is too long".into());
    }
    None
}

/// `report.final.md` → (`report.final`, `.md`); `.env` → (`.env`, ``). Port of `splitName`.
pub fn split_name(name: &str) -> (&str, &str) {
    match name.rfind('.') {
        Some(i) if i > 0 && i + 1 < name.len() => (&name[..i], &name[i..]),
        _ => (name, ""),
    }
}

/// `name`, or `stem copy.ext`, `stem copy 2.ext`, … until not in `existing`. Port of `uniqueName`.
pub fn unique_name(existing: &[String], name: &str) -> String {
    let taken = |n: &str| existing.iter().any(|e| e == n);
    if !taken(name) {
        return name.to_string();
    }
    let (stem, ext) = split_name(name);
    let mut n = 1;
    loop {
        let candidate = if n > 1 {
            format!("{stem} copy {n}{ext}")
        } else {
            format!("{stem} copy{ext}")
        };
        if !taken(&candidate) {
            return candidate;
        }
        n += 1;
    }
}

/// Non-empty segments (no normalization of `.`/`..`).
pub fn split_path(path: &str) -> Vec<&str> {
    path.split('/').filter(|s| !s.is_empty()).collect()
}

/// Collapse repeated slashes, resolve `.` and `..` (never above root), drop trailing slash. Always absolute.
pub fn normalize_path(path: &str) -> String {
    let mut out: Vec<&str> = Vec::new();
    for seg in split_path(path) {
        match seg {
            "." => {}
            ".." => {
                out.pop();
            }
            s => out.push(s),
        }
    }
    format!("/{}", out.join("/"))
}

pub fn join_path(parts: &[&str]) -> String {
    normalize_path(&parts.join("/"))
}

/// Directory part of an absolute normalized path (`/a/b` → `/a`, `/a` → `/`, `/` → `/`).
pub fn dirname(norm: &str) -> String {
    match norm.rfind('/') {
        Some(0) | None => "/".into(),
        Some(i) => norm[..i].to_string(),
    }
}

/// Last segment of an absolute normalized path (`/` → ``).
pub fn basename(norm: &str) -> String {
    norm.rsplit('/').next().unwrap_or("").to_string()
}

fn extension_of(name: &str) -> String {
    match name.rfind('.') {
        Some(i) if i > 0 => name[i..].to_lowercase(),
        _ => String::new(),
    }
}

/// File kind by extension; anything unknown is `file`.
pub fn kind_of(name: &str) -> String {
    contract::get()
        .extension_kinds
        .get(&extension_of(name))
        .cloned()
        .unwrap_or_else(|| "file".into())
}

/// `<prefix>_` plus 26 Crockford base32 characters.
pub fn is_id(prefix: char, s: &str) -> bool {
    if !contract::get()
        .id_prefixes
        .iter()
        .any(|p| p.len() == 1 && p.starts_with(prefix))
    {
        return false;
    }
    let mut it = s.chars();
    it.next() == Some(prefix)
        && it.next() == Some('_')
        && s.len() == 28
        && s[2..].chars().all(
            |c| matches!(c, '0'..='9' | 'A'..='H' | 'J' | 'K' | 'M' | 'N' | 'P'..='T' | 'V'..='Z'),
        )
}
