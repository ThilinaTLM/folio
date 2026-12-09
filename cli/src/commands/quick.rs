//! Quick shares: upload a local file or folder into the built-in `/Quick Shares` folder and print a link.
use crate::args::Parsed;
use crate::backend::Backend;
use crate::client::Req;
use crate::commands::files::{ensure_folder, push_bytes};
use crate::commands::share::{ShareOpts, share_with};
use crate::commands::sync::list_local;
use crate::contract;
use crate::ctx::Ctx;
use crate::error::{Result, conflict, not_found, usage};
use crate::names::{join_path, name_problem, split_path, unique_name};
use crate::output::emit;
use crate::tree::Item;
use crate::util::{iso_from_millis, now_millis, parse_expires, parse_iso_millis};
use crate::validate::{ProblemKind, upload_problem};
use crate::wire::{FolderDto, PatchShareBody};
use serde_json::{Value, json};
use std::path::PathBuf;

const DAY_MS: i64 = 86_400_000;

/// The local path a `share` argument means, if it is a quick share.
///
/// `./`, `../` and `~` always mean local (a missing one is an error). Any other path that exists on disk is local too,
/// unless `--remote`.
pub fn local_target(ctx: &Ctx, arg: &str, remote: bool) -> Result<Option<PathBuf>> {
    if remote {
        return Ok(None);
    }
    let explicit = arg == "."
        || arg == ".."
        || arg == "~"
        || ["./", "../", "~/", ".\\", "..\\", "~\\"]
            .iter()
            .any(|p| arg.starts_with(p));
    let path = match arg.strip_prefix('~') {
        Some(rest) if rest.is_empty() || rest.starts_with(['/', '\\']) => {
            ctx.home().join(rest.trim_start_matches(['/', '\\']))
        }
        _ => ctx.resolve(arg),
    };
    if std::fs::metadata(&path).is_ok() {
        return Ok(Some(path));
    }
    if explicit {
        return Err(not_found(format!("No such local path: {arg}")));
    }
    Ok(None)
}

/// The Quick Shares folder in the tree, if the user has one.
pub fn find_folder(b: &Backend) -> Option<FolderDto> {
    b.index
        .children(&b.index.root_id)
        .into_iter()
        .find_map(|i| match i {
            Item::Folder { folder, .. } if folder.builtin.as_deref() == Some("quick_shares") => {
                Some(folder)
            }
            _ => None,
        })
}

/// `expires 2027-01-08 (in 30 days)` or `never expires`.
fn describe_expiry(expires_at: Option<&str>, now: i64) -> String {
    let Some(e) = expires_at else {
        return "never expires".into();
    };
    let date: String = e.chars().take(10).collect();
    match parse_iso_millis(e).map(|ms| ms - now) {
        Some(left) if left <= 0 => format!("expired {date}"),
        Some(left) => {
            let days = (left + DAY_MS - 1) / DAY_MS;
            let unit = if days == 1 { "day" } else { "days" };
            format!("expires {date} (in {days} {unit})")
        }
        None => format!("expires {date}"),
    }
}

pub fn quick_share(ctx: &mut Ctx, p: &Parsed, local: &std::path::Path) -> Result<()> {
    if ctx.env_nonempty("FOLIO_SHARE").is_some() {
        return Err(usage(
            "Quick share is not available in guest mode (unset FOLIO_SHARE)",
        ));
    }
    let now = now_millis();
    let expires_at: Option<String> = match p.str("expires") {
        Some(e) if e.trim() == "never" => None,
        Some(e) => Some(parse_expires(&e, now)?),
        None => Some(iso_from_millis(
            now + contract::get().quick_share_expiry_days * DAY_MS,
        )),
    };
    let fresh = p.flag("new");
    let meta = std::fs::metadata(local)?;
    let base_name = local
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .ok_or_else(|| usage("Cannot quick-share the filesystem root"))?;
    if let Some(n) = name_problem(&base_name) {
        return Err(conflict("invalid_name", format!("{n} (\"{base_name}\")")));
    }

    // Read and check everything before any request that changes something.
    let mut files: Vec<(String, Vec<u8>)> = Vec::new();
    if meta.is_dir() {
        for rel in list_local(local, "")? {
            for seg in split_path(&rel) {
                if let Some(n) = name_problem(seg) {
                    return Err(conflict("invalid_name", format!("{n} (\"{rel}\")")));
                }
            }
            files.push((rel.clone(), std::fs::read(local.join(&rel))?));
        }
    } else {
        files.push((base_name.clone(), std::fs::read(local)?));
    }
    let mut ob = Backend::open_owner(ctx)?;
    ob.assert_token_writable()?;
    let limits = ob.limits()?;
    for (rel, bytes) in &files {
        let name = rel.rsplit('/').next().unwrap_or(rel);
        if let Some(problem) = upload_problem(name, bytes, true, &limits) {
            let code = if problem.kind == ProblemKind::Size {
                "file_too_large"
            } else {
                "invalid_content"
            };
            return Err(conflict(code, format!("{rel}: {}", problem.message)));
        }
    }

    // The folder comes from the server (created or adopted on first use), never found by name.
    let qs: FolderDto = ob
        .client
        .json("POST", "/api/folders/quick-shares", Req::new())?;
    ob.index.add_folder(qs.clone());
    let qs_path = ob.index.path_of(&qs.id);

    let taken: Vec<String> = ob
        .index
        .children(&qs.id)
        .iter()
        .map(|i| i.name().to_string())
        .collect();
    let name = if fresh {
        unique_name(&taken, &base_name)
    } else {
        base_name.clone()
    };
    // `unchanged` when the name existed and every upload was skipped (same hash).
    let (target_id, path, replaced, unchanged, actions) = if meta.is_dir() {
        let existed = ob.index.child_folder(&qs.id, &name).is_some();
        let dest = join_path(&[&qs_path, &name]);
        let folder = ensure_folder(&mut ob, &dest, true)?;
        let mut actions: Vec<Value> = Vec::new();
        let mut all_same = true;
        for (rel, bytes) in &files {
            let (dir_part, fname) = rel.rsplit_once('/').unwrap_or(("", rel));
            let parent = ensure_folder(&mut ob, &join_path(&[&dest, dir_part]), true)?;
            let r = push_bytes(&mut ob, &parent, fname, bytes, true)?;
            all_same &= r.action == "unchanged";
            actions.push(json!({ "action": r.action, "path": r.path }));
        }
        (folder.id, dest, existed, existed && all_same, Some(actions))
    } else {
        let existed = ob.index.child_file(&qs.id, &name).is_some();
        let r = push_bytes(&mut ob, &qs, &name, &files[0].1, true)?;
        let same = r.action == "unchanged";
        (r.id, r.path, existed, existed && same, None)
    };

    let opts = ShareOpts {
        edit: p.flag("edit"),
        label: p.str("label"),
        expires: None,
        fresh,
    };
    let res = share_with(&ob, &target_id, &opts, expires_at.clone(), Some(ctx))?;
    let mut final_expiry = res.share.expires_at.clone();
    if res.reused && res.share.expires_at != expires_at {
        ob.client.none(
            "PATCH",
            &format!("/api/shares/{}", res.share.id),
            Req::new().json(serde_json::to_value(PatchShareBody {
                expires_at: expires_at.clone(),
            })?),
        )?;
        final_expiry = expires_at;
    }

    let outcome = if unchanged {
        "unchanged"
    } else if replaced {
        "replaced"
    } else {
        "created"
    };
    let mut parts = vec![outcome.to_string()];
    if res.reused {
        parts.push("same link".into());
    }
    parts.push(describe_expiry(final_expiry.as_deref(), now));
    let mut value = json!({
        "path": path,
        "url": res.url,
        "outcome": outcome,
        "replaced": replaced,
        "reused": res.reused,
        "expires_at": final_expiry,
        "share": res.share,
    });
    if let (Some(a), Some(m)) = (actions, value.as_object_mut()) {
        m.insert("actions".into(), Value::Array(a));
    }
    emit(ctx, &value, &[res.url.clone(), parts.join(" \u{b7} ")]);
    Ok(())
}
