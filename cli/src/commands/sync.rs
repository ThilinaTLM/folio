use crate::args::{self, parse};
use crate::backend::Backend;
use crate::commands::files::{ensure_folder, push_bytes};
use crate::ctx::Ctx;
use crate::error::{Result, conflict, not_found, usage};
use crate::names::{join_path, name_problem, split_path};
use crate::output::{emit, note};
use crate::tree::Item;
use crate::util::{locale_cmp, sha256};
use crate::validate::upload_problem;
use serde_json::{Map, Value, json};
use std::collections::{HashMap, HashSet};
use std::path::Path;

const SKIP: [&str; 3] = [".git", ".DS_Store", "node_modules"];

/// Relative `/`-separated file paths under `dir`, sorted. Skips VCS and OS noise.
pub fn list_local(dir: &Path, rel: &str) -> std::io::Result<Vec<String>> {
    let mut entries: Vec<_> = std::fs::read_dir(dir.join(rel))?.collect::<std::io::Result<_>>()?;
    entries.sort_by(|a, b| {
        locale_cmp(
            &a.file_name().to_string_lossy(),
            &b.file_name().to_string_lossy(),
        )
    });
    let mut out = Vec::new();
    for e in entries {
        let name = e.file_name().to_string_lossy().to_string();
        if SKIP.contains(&name.as_str()) {
            continue;
        }
        let r = if rel.is_empty() {
            name
        } else {
            format!("{rel}/{name}")
        };
        let t = e.file_type()?;
        if t.is_dir() {
            out.extend(list_local(dir, &r)?);
        } else if t.is_file() {
            out.push(r);
        }
    }
    Ok(out)
}

pub fn sync(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    if ctx.env_nonempty("FOLIO_SHARE").is_some() {
        return Err(usage(
            "sync is not available in guest mode (unset FOLIO_SHARE)",
        ));
    }
    let p = parse(
        argv,
        &[
            args::flag("delete"),
            args::flag("dry-run"),
            args::flag("no-validate"),
            args::flag("mkdir"),
        ],
        Some(2),
        Some(2),
    )?;
    let local_dir = ctx.resolve(&p.positionals[0]);
    let dest = p.positionals[1].clone();
    let dry = p.flag("dry-run");
    let validate = !p.flag("no-validate");
    let local_files = list_local(&local_dir, "")
        .map_err(|_| not_found(format!("No such local directory: {}", p.positionals[0])))?;
    let mut ob = Backend::open_owner(ctx)?;
    let limits = ob.limits()?;
    let dest_item = ob.resolve(&dest);
    if let Some(Item::File { path, .. }) = &dest_item {
        return Err(conflict(
            "name_conflict",
            format!("{path} is a file, not a folder"),
        ));
    }

    // Check names and content before changing anything.
    let mut unchanged: HashSet<String> = HashSet::new();
    for rel in &local_files {
        let name = rel.rsplit('/').next().unwrap_or(rel);
        let bytes = std::fs::read(local_dir.join(rel))?;
        for seg in split_path(rel) {
            if let Some(n) = name_problem(seg) {
                return Err(conflict("invalid_name", format!("{n} (\"{rel}\")")));
            }
        }
        if let Some(d) = &dest_item
            && let Some(Item::File { file, .. }) = ob.resolve(&join_path(&[d.path(), rel]))
            && file.hash == sha256(&bytes)
        {
            unchanged.insert(rel.clone());
            continue;
        }
        if let Some(problem) = upload_problem(name, &bytes, validate, &limits) {
            return Err(conflict(
                "invalid_content",
                format!("{rel}: {}", problem.message),
            ));
        }
    }

    let dest_path = dest_item
        .as_ref()
        .map_or_else(|| join_path(&[&dest]), |d| d.path().to_string());
    let mut actions: Vec<(String, String)> = Vec::new();
    if !dry {
        ensure_folder(&mut ob, &dest_path, true)?;
    }
    for rel in &local_files {
        let full = join_path(&[&dest_path, rel]);
        if unchanged.contains(rel) {
            actions.push(("unchanged".into(), full));
            continue;
        }
        let bytes = std::fs::read(local_dir.join(rel))?;
        let name = rel.rsplit('/').next().unwrap_or(rel);
        if dry {
            let action = if ob.resolve(&full).is_some() {
                "updated"
            } else {
                "created"
            };
            actions.push((action.into(), full));
            continue;
        }
        let dir_part = rel.rsplit_once('/').map_or("", |(d, _)| d);
        let parent = ensure_folder(&mut ob, &join_path(&[&dest_path, dir_part]), true)?;
        let r = push_bytes(&mut ob, &parent, name, &bytes, validate)?;
        actions.push((r.action, r.path));
    }

    if p.flag("delete")
        && let Some(Item::Folder { folder, .. }) = &dest_item
    {
        let keep: HashSet<String> = local_files
            .iter()
            .map(|r| join_path(&[&dest_path, r]))
            .collect();
        let mut keep_dirs: HashSet<String> = HashSet::new();
        for r in &local_files {
            let segs: Vec<&str> = r.split('/').collect();
            let dirs = &segs[..segs.len() - 1];
            for i in 1..=dirs.len() {
                keep_dirs.insert(join_path(&[&dest_path, &dirs[..i].join("/")]));
            }
        }
        let mut doomed: Vec<Item> = Vec::new();
        let mut gone: HashSet<String> = HashSet::new();
        for it in ob.index.walk(&folder.id) {
            let path = it.path();
            let parent = &path[..path.rfind('/').unwrap_or(0)];
            if gone.contains(parent) {
                continue; // inside a folder already going
            }
            let dead = match &it {
                Item::File { .. } => !keep.contains(path),
                Item::Folder { .. } => !keep_dirs.contains(path),
            };
            if dead {
                if it.is_folder() {
                    gone.insert(path.to_string());
                }
                doomed.push(it);
            }
        }
        for it in &doomed {
            if !dry {
                ob.trash(it)?;
            }
            actions.push(("deleted".into(), it.path().to_string()));
        }
    }

    let mut counts: Map<String, Value> = Map::new();
    let mut tally: HashMap<&str, u64> = HashMap::new();
    for (a, _) in &actions {
        let n = tally.entry(a.as_str()).or_insert(0);
        *n += 1;
        counts.insert(a.clone(), json!(*n));
    }
    let mut summary = counts
        .iter()
        .map(|(k, v)| format!("{v} {k}"))
        .collect::<Vec<_>>()
        .join(", ");
    if summary.is_empty() {
        summary = "nothing to do".into();
    }
    if dry {
        note(ctx, "Dry run: nothing was changed.");
    }
    let mut lines: Vec<String> = actions
        .iter()
        .filter(|(a, _)| a != "unchanged")
        .map(|(a, p)| format!("{a} {p}"))
        .collect();
    lines.push(summary);
    let acts: Vec<Value> = actions
        .iter()
        .map(|(a, p)| json!({ "action": a, "path": p }))
        .collect();
    emit(
        ctx,
        &json!({ "dry_run": dry, "counts": counts, "actions": acts }),
        &lines,
    );
    Ok(())
}
