//! Argument parsing with the semantics of Node's strict `util.parseArgs` (which the TypeScript CLI used), the guest
//! `--share` split and global option hoisting.
use crate::error::{Result, usage};
use crate::share_ref::looks_like_share_ref;
use std::collections::HashMap;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Bool,
    Str,
    /// A string that may repeat.
    Multi,
}

pub struct Opt {
    pub name: &'static str,
    pub short: Option<char>,
    pub kind: Kind,
}

pub const fn flag(name: &'static str) -> Opt {
    Opt {
        name,
        short: None,
        kind: Kind::Bool,
    }
}
pub const fn flag_s(name: &'static str, short: char) -> Opt {
    Opt {
        name,
        short: Some(short),
        kind: Kind::Bool,
    }
}
pub const fn string(name: &'static str) -> Opt {
    Opt {
        name,
        short: None,
        kind: Kind::Str,
    }
}
pub const fn multi(name: &'static str) -> Opt {
    Opt {
        name,
        short: None,
        kind: Kind::Multi,
    }
}

/// The hidden option that carries a guest `--share` value (see `split_share_flag`).
pub const GUEST: Opt = string("guest");

#[derive(Debug, Default)]
pub struct Parsed {
    flags: HashMap<String, bool>,
    strings: HashMap<String, Vec<String>>,
    pub positionals: Vec<String>,
}

impl Parsed {
    pub fn flag(&self, name: &str) -> bool {
        self.flags.get(name).copied().unwrap_or(false)
    }
    /// The last value of a string option.
    pub fn str(&self, name: &str) -> Option<String> {
        self.strings.get(name).and_then(|v| v.last().cloned())
    }
    pub fn list(&self, name: &str) -> Vec<String> {
        self.strings.get(name).cloned().unwrap_or_default()
    }
}

fn describe(o: &Opt) -> String {
    match (o.short, o.kind) {
        (Some(s), _) => format!("-{s}, --{}", o.name),
        (None, Kind::Bool) => format!("--{}", o.name),
        (None, _) => format!("--{} <value>", o.name),
    }
}

/// `--json` and `-h/--help` are accepted by every command.
pub fn parse(
    argv: &[String],
    options: &[Opt],
    min: Option<usize>,
    max: Option<usize>,
) -> Result<Parsed> {
    let json = flag("json");
    let help = flag_s("help", 'h');
    let find_long = |n: &str| options.iter().chain([&json, &help]).find(|o| o.name == n);
    let find_short = |c: char| {
        options
            .iter()
            .chain([&json, &help])
            .find(|o| o.short == Some(c))
    };
    let mut p = Parsed::default();
    let mut i = 0;
    let unknown = |a: &str| usage(format!("Unknown option '{a}'"));
    let set = |p: &mut Parsed, o: &Opt, v: Option<String>| match v {
        None => {
            p.flags.insert(o.name.to_string(), true);
        }
        Some(v) => {
            let e = p.strings.entry(o.name.to_string()).or_default();
            if o.kind == Kind::Str {
                e.clear();
            }
            e.push(v);
        }
    };
    while i < argv.len() {
        let a = &argv[i];
        i += 1;
        if a == "--" {
            p.positionals.extend(argv[i..].iter().cloned());
            break;
        }
        if let Some(body) = a.strip_prefix("--") {
            let (name, inline) = match body.split_once('=') {
                Some((n, v)) => (n, Some(v.to_string())),
                None => (body, None),
            };
            let o = find_long(name).ok_or_else(|| unknown(&format!("--{name}")))?;
            if o.kind == Kind::Bool {
                if inline.is_some() {
                    return Err(usage(format!(
                        "Option '{}' does not take an argument",
                        describe(o)
                    )));
                }
                set(&mut p, o, None);
            } else if let Some(v) = inline {
                set(&mut p, o, Some(v));
            } else {
                match argv.get(i) {
                    None => {
                        return Err(usage(format!("Option '{}' argument missing", describe(o))));
                    }
                    Some(v) if v.len() > 1 && v.starts_with('-') => {
                        return Err(usage(format!(
                            "Option '--{n}' argument is ambiguous.\nDid you forget to specify the option argument for '--{n}'?\nTo specify an option argument starting with a dash use '--{n}=-XYZ'.",
                            n = o.name
                        )));
                    }
                    Some(v) => {
                        set(&mut p, o, Some(v.clone()));
                        i += 1;
                    }
                }
            }
        } else if a.len() > 1 && a.starts_with('-') {
            // A cluster of short options; all of ours are booleans.
            for c in a[1..].chars() {
                let o = find_short(c).ok_or_else(|| unknown(&format!("-{c}")))?;
                set(&mut p, o, None);
            }
        } else {
            p.positionals.push(a.clone());
        }
    }
    if min.is_some_and(|m| p.positionals.len() < m) {
        return Err(usage("Missing argument (see --help)"));
    }
    if let Some(m) = max
        && p.positionals.len() > m
    {
        return Err(usage(format!(
            "Unexpected argument \"{}\"",
            p.positionals[m]
        )));
    }
    Ok(p)
}

/// `--share <link|token>` is guest mode; a bare `--share` (push) means "print a view link". Splits the two.
pub fn split_share_flag(argv: &[String], allow_bare: bool) -> Result<Vec<String>> {
    let mut out = Vec::new();
    let mut i = 0;
    while i < argv.len() {
        let a = &argv[i];
        if a == "--" {
            out.extend(argv[i..].iter().cloned());
            break;
        }
        if a == "--share" {
            match argv.get(i + 1) {
                Some(next) if looks_like_share_ref(next) => {
                    out.push(format!("--guest={next}"));
                    i += 1;
                }
                _ if allow_bare => out.push("--share".into()),
                _ => return Err(usage("--share needs a share link or fols_… token")),
            }
        } else if let Some(v) = a.strip_prefix("--share=") {
            if looks_like_share_ref(v) {
                out.push(format!("--guest={v}"));
            } else {
                return Err(usage("--share needs a share link or fols_… token"));
            }
        } else {
            out.push(a.clone());
        }
        i += 1;
    }
    Ok(out)
}

/// Global options may come before the command (`folio --share <link> ls`, `folio --json whoami`): move them after
/// it, where each command's own parser reads them.
pub fn hoist_globals(argv: &[String]) -> Vec<String> {
    let mut globals = Vec::new();
    let mut i = 0;
    while i < argv.len() {
        let a = &argv[i];
        if a == "--json" || a.starts_with("--share=") {
            globals.push(a.clone());
            i += 1;
        } else if a == "--share" && i + 1 < argv.len() {
            globals.push(a.clone());
            globals.push(argv[i + 1].clone());
            i += 2;
        } else {
            break;
        }
    }
    if globals.is_empty() || i >= argv.len() {
        return argv.to_vec();
    }
    let mut out = vec![argv[i].clone()];
    out.extend(argv[i + 1..].iter().cloned());
    out.extend(globals);
    out
}
