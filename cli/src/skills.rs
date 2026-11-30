//! The bundled agent skill: listing, reference resolution, rendering, the cache copy and the installed stub.
use crate::error::{Result, conflict, not_found, usage};
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/skill_data.rs"));
}

/// Relative path (`folio/SKILL.md`, `folio/references/x.md`) → text.
pub type SkillFiles = BTreeMap<String, String>;

/// The files of `cli/skill-data`, embedded at build time.
pub fn bundled_skill_files() -> SkillFiles {
    embedded::SKILL_FILES
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

#[derive(Debug, Serialize)]
pub struct SkillInfo {
    pub name: String,
    pub description: String,
    pub references: Vec<String>,
    pub templates: Vec<String>,
}

fn skill_names(files: &SkillFiles) -> Vec<String> {
    let mut names: Vec<String> = files
        .keys()
        .filter(|p| p.ends_with("/SKILL.md"))
        .map(|p| p.split('/').next().unwrap_or("").to_string())
        .collect();
    names.sort();
    names.dedup();
    names
}

/// `description:` from the front matter, else the first line of the body that is not a heading.
fn describe(md: &str) -> String {
    let front = md
        .strip_prefix("---\n")
        .and_then(|r| r.find("\n---").map(|i| (&r[..i], &r[i + 4..])));
    if let Some((fm, _)) = front {
        let mut rest = fm;
        loop {
            if let Some(v) = rest.strip_prefix("description:") {
                let v = v.trim_start();
                let line = v.lines().next().unwrap_or("").trim();
                if !line.is_empty() {
                    let line = line.strip_prefix(['"', '\'']).unwrap_or(line);
                    return line.strip_suffix(['"', '\'']).unwrap_or(line).to_string();
                }
            }
            match rest.find('\n') {
                Some(i) => rest = &rest[i + 1..],
                None => break,
            }
        }
    }
    let body = match front {
        Some((_, after)) => after.strip_prefix('\n').unwrap_or(after),
        None => md,
    };
    body.lines()
        .map(str::trim)
        .find(|l| !l.is_empty() && !l.starts_with('#'))
        .unwrap_or("")
        .to_string()
}

fn under(files: &SkillFiles, name: &str, dir: &str) -> Vec<String> {
    let prefix = format!("{name}/{dir}/");
    files
        .keys()
        .filter(|p| p.starts_with(&prefix))
        .map(|p| p[name.len() + 1..].to_string())
        .collect()
}

pub fn list_skills(files: &SkillFiles) -> Vec<SkillInfo> {
    skill_names(files)
        .into_iter()
        .map(|name| SkillInfo {
            description: describe(&files[&format!("{name}/SKILL.md")]),
            references: under(files, &name, "references"),
            templates: under(files, &name, "templates"),
            name,
        })
        .collect()
}

fn need(files: &SkillFiles, name: &str) -> Result<()> {
    let names = skill_names(files);
    if names.iter().any(|n| n == name) {
        return Ok(());
    }
    let avail = if names.is_empty() {
        "none".to_string()
    } else {
        names.join(", ")
    };
    Err(not_found(format!(
        "No skill named \"{name}\" (available: {avail})"
    )))
}

/// Pick a reference or template file of skill `name`. Accepts a relative path (`references/excalidraw.md`,
/// `templates/diagram.excalidraw`), or a bare name with or without extension (`excalidraw`, `diagram.excalidraw`).
pub fn resolve_ref(files: &SkillFiles, name: &str, reference: &str) -> Result<String> {
    need(files, name)?;
    let mut r = reference.trim();
    r = r.strip_prefix("./").unwrap_or(r);
    if let Some(rest) = r.strip_prefix(&format!("{name}/")) {
        r = rest;
    }
    let all: Vec<String> = files
        .keys()
        .filter_map(|p| p.strip_prefix(&format!("{name}/")).map(str::to_string))
        .collect();
    if all.iter().any(|p| p == r) {
        return Ok(r.to_string());
    }
    let nested: Vec<&String> = all.iter().filter(|p| p.as_str() != "SKILL.md").collect();
    let base = |p: &str| p[p.rfind('/').map_or(0, |i| i + 1)..].to_string();
    let stem = |p: &str| {
        let b = base(p);
        match b.rfind('.') {
            Some(i) if i > 0 => b[..i].to_string(),
            _ => b,
        }
    };
    let exact: Vec<&String> = nested.iter().copied().filter(|p| base(p) == r).collect();
    let hits = if exact.is_empty() {
        nested.iter().copied().filter(|p| stem(p) == r).collect()
    } else {
        exact
    };
    match hits.len() {
        1 => Ok(hits[0].clone()),
        0 => Err(not_found(format!(
            "No reference or template \"{reference}\" in skill {name} (have: {})",
            nested
                .iter()
                .map(|s| s.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ))),
        _ => Err(usage(format!(
            "\"{reference}\" is ambiguous: {}. Use the full relative path.",
            hits.iter()
                .map(|s| s.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ))),
    }
}

#[derive(Debug, Serialize)]
pub struct SkillFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct SkillOutput {
    pub name: String,
    pub files: Vec<SkillFile>,
}

pub fn get_skill(
    files: &SkillFiles,
    name: &str,
    refs: &[String],
    full: bool,
) -> Result<SkillOutput> {
    need(files, name)?;
    let mut paths: Vec<String> = Vec::new();
    if full {
        paths.push("SKILL.md".into());
        paths.extend(under(files, name, "references"));
        paths.extend(under(files, name, "templates"));
    } else if !refs.is_empty() {
        for r in refs {
            paths.push(resolve_ref(files, name, r)?);
        }
    } else {
        paths.push("SKILL.md".into());
    }
    let mut seen = Vec::new();
    paths.retain(|p| {
        let new = !seen.contains(p);
        seen.push(p.clone());
        new
    });
    Ok(SkillOutput {
        name: name.to_string(),
        files: paths
            .into_iter()
            .map(|path| SkillFile {
                content: files[&format!("{name}/{path}")].clone(),
                path,
            })
            .collect(),
    })
}

/// Plain-text rendering: raw content for one file, `=== path ===` separated sections for several.
pub fn render_skill(out: &SkillOutput) -> String {
    if out.files.len() == 1 {
        return out.files[0].content.clone();
    }
    out.files
        .iter()
        .map(|f| format!("=== {} ===\n{}\n", f.path, f.content.trim_end_matches('\n')))
        .collect::<Vec<_>>()
        .join("\n")
}

/// Write the bundled files to `<root>/<name>/…` (the version-specific cache).
pub fn materialize(files: &SkillFiles, root: &Path) -> Result<()> {
    for (p, content) in files {
        let out = root.join(p);
        if let Some(parent) = out.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(out, content)?;
    }
    Ok(())
}

pub fn stub_skill() -> &'static str {
    "---
name: folio
description: Use the folio CLI to create, update, organise and share files (Markdown, Mermaid, Excalidraw, draw.io) in a Folio workspace. Use when the user asks to put a doc or diagram in Folio or to share one.
---

# Folio

Before using Folio, run `folio skills get folio` and follow what it prints. It always matches the installed CLI version.
Run `folio skills get folio --full` for every reference and template, or `folio skills list` to see what exists.
"
}

pub fn install_stub(dir: &Path, force: bool) -> Result<PathBuf> {
    use std::io::Write;
    let path = dir.join("SKILL.md");
    std::fs::create_dir_all(dir)?;
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true);
    if force {
        opts.create(true).truncate(true);
    } else {
        opts.create_new(true);
    }
    match opts.open(&path) {
        Ok(mut f) => f.write_all(stub_skill().as_bytes())?,
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            return Err(conflict(
                "exists",
                format!(
                    "{} already exists (use --force to overwrite)",
                    path.display()
                ),
            ));
        }
        Err(e) => return Err(e.into()),
    }
    Ok(path)
}
