//! Embeds what the binary needs from the repository:
//! - `skill-data/**` as `OUT_DIR/skill_data.rs` (found at build time, so adding a file needs no code change),
//! - the `constants` of `contract.json` as `OUT_DIR/constants.json` (the schemas are only used by tests),
//! - version, git short SHA and the GitHub repo slug as `FOLIO_*` compile-time env vars.
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::{env, fs};

fn walk(dir: &Path, base: &Path, out: &mut Vec<(String, PathBuf)>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for entry in rd.flatten() {
        let path = entry.path();
        if path.is_dir() {
            walk(&path, base, out);
        } else {
            let rel = path
                .strip_prefix(base)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            out.push((rel, path));
        }
    }
}

fn git(args: &[&str]) -> Option<String> {
    let out = Command::new("git").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8(out.stdout).ok()?.trim().to_string();
    (!s.is_empty()).then_some(s)
}

/// `git@github.com:owner/name.git` or `https://github.com/owner/name(.git)` → `owner/name`.
fn repo_slug(remote: &str) -> Option<String> {
    let rest = &remote[remote.find("github.com")? + "github.com".len()..];
    let rest = rest.trim_start_matches([':', '/']).trim_end_matches('/');
    let rest = rest.strip_suffix(".git").unwrap_or(rest);
    let mut parts = rest.split('/');
    let (owner, name) = (parts.next()?, parts.next()?);
    (!owner.is_empty() && !name.is_empty() && parts.next().is_none())
        .then(|| format!("{owner}/{name}"))
}

fn main() {
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let root = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());

    // Skill data.
    let skills = root.join("skill-data");
    println!("cargo:rerun-if-changed=skill-data");
    let mut files = Vec::new();
    walk(&skills, &skills, &mut files);
    files.sort();
    let mut src = String::from("pub static SKILL_FILES: &[(&str, &str)] = &[\n");
    for (rel, path) in &files {
        writeln!(
            src,
            "    ({rel:?}, include_str!({:?})),",
            path.to_string_lossy()
        )
        .unwrap();
    }
    src.push_str("];\n");
    fs::write(out_dir.join("skill_data.rs"), src).unwrap();

    // Contract constants.
    println!("cargo:rerun-if-changed=contract.json");
    let contract: serde_json::Value =
        serde_json::from_str(&fs::read_to_string(root.join("contract.json")).unwrap())
            .expect("contract.json is not valid JSON");
    let constants = contract
        .get("constants")
        .expect("contract.json has no `constants`");
    fs::write(out_dir.join("constants.json"), constants.to_string()).unwrap();

    // Version, git SHA, repo.
    println!("cargo:rerun-if-env-changed=FOLIO_CLI_VERSION");
    println!("cargo:rerun-if-env-changed=GITHUB_SHA");
    for p in [".git/HEAD", ".git/logs/HEAD"] {
        if root.join("..").join(p).exists() {
            println!("cargo:rerun-if-changed=../{p}");
        }
    }
    let version = env::var("FOLIO_CLI_VERSION")
        .ok()
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| env::var("CARGO_PKG_VERSION").unwrap());
    let sha = env::var("GITHUB_SHA")
        .ok()
        .filter(|s| s.len() >= 7)
        .map(|s| s[..7].to_string())
        .or_else(|| git(&["rev-parse", "--short=7", "HEAD"]))
        .unwrap_or_else(|| "unknown".into());
    let repo = git(&["remote", "get-url", "origin"])
        .and_then(|r| repo_slug(&r))
        .unwrap_or_else(|| "ThilinaTLM/folio".into());
    println!("cargo:rustc-env=FOLIO_VERSION={version}");
    println!("cargo:rustc-env=FOLIO_GIT_SHA={sha}");
    println!("cargo:rustc-env=FOLIO_REPO={repo}");
}
