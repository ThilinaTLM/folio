//! Small helpers: hashing, formatting, URLs, local paths, dates, JS-compatible text details.
use crate::error::{CliError, Result, usage};
use sha2::{Digest, Sha256};
use std::cmp::Ordering;
use std::path::{Component, Path, PathBuf};

pub fn sha256(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(64);
    for b in Sha256::digest(bytes) {
        s.push_str(&format!("{b:02x}"));
    }
    s
}

/// `1.5 KB`, `12 MB`: one decimal below 10, rounded half up like JS `toFixed`, in exact integer arithmetic.
pub fn human_size(n: u64) -> String {
    if n < 1024 {
        return format!("{n} B");
    }
    let units = ["KB", "MB", "GB"];
    let mut d: u128 = 1024;
    let mut i = 0;
    let n = n as u128;
    while n >= d * 1024 && i < units.len() - 1 {
        d *= 1024;
        i += 1;
    }
    if n < 10 * d {
        let t = (n * 10 + d / 2) / d;
        format!("{}.{} {}", t / 10, t % 10, units[i])
    } else {
        format!("{} {}", (n + d / 2) / d, units[i])
    }
}

/// Order like `String.prototype.localeCompare` for typical file names: case-insensitive first, lowercase before
/// uppercase on ties.
pub fn locale_cmp(a: &str, b: &str) -> Ordering {
    a.to_lowercase()
        .cmp(&b.to_lowercase())
        .then_with(|| b.cmp(a))
}

/// `encodeURIComponent`.
pub fn encode_uri_component(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// `application/x-www-form-urlencoded` (what `URLSearchParams` writes).
pub fn form_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || b"*-._".contains(&b) {
            out.push(b as char);
        } else if b == b' ' {
            out.push('+');
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// Lexical `path.resolve`: join, drop `.`, apply `..`; an absolute `p` replaces `base`.
pub fn resolve(base: &Path, p: impl AsRef<Path>) -> PathBuf {
    let joined = base.join(p.as_ref());
    let mut out = PathBuf::new();
    for c in joined.components() {
        match c {
            Component::CurDir => {}
            Component::ParentDir => {
                if !out.pop() {
                    out.push("..");
                }
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

// ---- URLs -------------------------------------------------------------------------------------

/// The parts of an http(s) URL the CLI needs.
#[derive(Debug, PartialEq, Eq)]
pub struct Url {
    /// `https://host[:port]`, lowercase, default port dropped.
    pub origin: String,
    /// Path without query and fragment (`/` when empty).
    pub pathname: String,
}

/// Like `new URL(input)` for http(s) URLs. Other schemes are a usage error, as are things that aren't URLs.
pub fn parse_url(input: &str) -> Result<Url> {
    let s = input.trim();
    let bad = || {
        usage(format!(
            "\"{input}\" is not a valid URL (expected https://folio.example.com)"
        ))
    };
    let colon = s.find(':').ok_or_else(bad)?;
    let scheme = s[..colon].to_ascii_lowercase();
    let valid_scheme = scheme
        .chars()
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic())
        && scheme
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "+-.".contains(c));
    if !valid_scheme {
        return Err(bad());
    }
    if scheme != "http" && scheme != "https" {
        return Err(usage("The URL must start with http:// or https://"));
    }
    let rest = s[colon + 1..].trim_start_matches(['/', '\\']);
    let end = rest.find(['/', '\\', '?', '#']).unwrap_or(rest.len());
    let mut authority = &rest[..end];
    if let Some(at) = authority.rfind('@') {
        authority = &authority[at + 1..];
    }
    let (host, port) = match authority.rfind(':') {
        Some(i) if !authority.ends_with(']') => (&authority[..i], &authority[i + 1..]),
        _ => (authority, ""),
    };
    if host.is_empty()
        || host.contains(char::is_whitespace)
        || !port.chars().all(|c| c.is_ascii_digit())
    {
        return Err(bad());
    }
    let default = if scheme == "http" { "80" } else { "443" };
    let mut origin = format!("{scheme}://{}", host.to_ascii_lowercase());
    if !port.is_empty() && port != default {
        origin.push(':');
        origin.push_str(port.trim_start_matches('0'));
    }
    let tail = &rest[end..];
    let path = tail
        .split(['?', '#'])
        .next()
        .unwrap_or("")
        .replace('\\', "/");
    let pathname = if path.is_empty() {
        "/".to_string()
    } else {
        path
    };
    Ok(Url { origin, pathname })
}

// ---- dates ------------------------------------------------------------------------------------

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

fn civil_from_days(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// `new Date(ms).toISOString()`.
pub fn iso_from_millis(ms: i64) -> String {
    let days = ms.div_euclid(86_400_000);
    let rem = ms.rem_euclid(86_400_000);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}.{:03}Z",
        rem / 3_600_000,
        rem / 60_000 % 60,
        rem / 1000 % 60,
        rem % 1000
    )
}

/// ISO 8601 date or date-time → epoch milliseconds (date-times without an offset count as UTC).
pub fn parse_iso_millis(s: &str) -> Option<i64> {
    let s = s.trim();
    let (date, time) = match s.find(['T', ' ']) {
        Some(i) => (&s[..i], Some(&s[i + 1..])),
        None => (s, None),
    };
    let mut dp = date.split('-');
    let y: i64 = dp.next()?.parse().ok()?;
    let m: i64 = dp.next().map_or(Some(1), |v| v.parse().ok())?;
    let d: i64 = dp.next().map_or(Some(1), |v| v.parse().ok())?;
    if dp.next().is_some()
        || !(1..=12).contains(&m)
        || !(1..=31).contains(&d)
        || date.split('-').next()?.len() != 4
    {
        return None;
    }
    let mut ms = days_from_civil(y, m, d) * 86_400_000;
    if let Some(t) = time {
        let (clock, offset) = match t.find(['Z', 'z', '+']).or_else(|| t.rfind('-')) {
            Some(i) => (&t[..i], Some(&t[i..])),
            None => (t, None),
        };
        let mut cp = clock.split(':');
        let h: i64 = cp.next()?.parse().ok()?;
        let mi: i64 = cp.next()?.parse().ok()?;
        let sec = cp.next().unwrap_or("0");
        if cp.next().is_some() || h > 24 || mi > 59 {
            return None;
        }
        let (whole, frac) = sec.split_once('.').unwrap_or((sec, ""));
        let secs: i64 = whole.parse().ok()?;
        let millis: i64 = format!("{frac:0<3}")[..3].parse().ok()?;
        if secs > 59 || !frac.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
        ms += ((h * 60 + mi) * 60 + secs) * 1000 + millis;
        if let Some(o) = offset
            && o.len() > 1
        {
            let sign = if o.starts_with('-') { -1 } else { 1 };
            let (oh, om) = o[1..].split_once(':').unwrap_or((&o[1..], "0"));
            let (oh, om): (i64, i64) = (oh.parse().ok()?, om.parse().ok()?);
            ms -= sign * (oh * 60 + om) * 60_000;
        }
    }
    Some(ms)
}

/// `7d`, `12h`, `30m`, `2w`, or an ISO date/time → ISO timestamp.
pub fn parse_expires(v: &str, now_ms: i64) -> Result<String> {
    let t = v.trim();
    let digits = t.len() - t.trim_start_matches(|c: char| c.is_ascii_digit()).len();
    if digits > 0 && t.len() == digits + 1 {
        let mult = match &t[digits..] {
            "m" => Some(60_000),
            "h" => Some(3_600_000),
            "d" => Some(86_400_000),
            "w" => Some(604_800_000),
            _ => None,
        };
        if let (Some(mult), Ok(n)) = (mult, t[..digits].parse::<i64>()) {
            return Ok(iso_from_millis(now_ms + n * mult));
        }
    }
    match parse_iso_millis(v) {
        Some(ms) => Ok(iso_from_millis(ms)),
        None => Err(usage(format!(
            "Bad --expires \"{v}\": use 7d, 12h, 30m, 2w or a date"
        ))),
    }
}

pub fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as i64)
}

pub fn internal(msg: impl Into<String>) -> CliError {
    CliError::new(crate::error::EXIT_SERVER, "internal", msg)
}
