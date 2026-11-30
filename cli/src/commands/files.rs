use crate::args::{self, GUEST, parse};
use crate::backend::{Backend, open_backend};
use crate::client::Req;
use crate::commands::share::{ShareOpts, share_target};
use crate::ctx::Ctx;
use crate::error::{Result, conflict, not_found, usage};
use crate::names::{basename, dirname, join_path, name_problem, normalize_path, split_path};
use crate::output::{emit, emit_line, note};
use crate::tree::Item;
use crate::util::{encode_uri_component, human_size, sha256};
use crate::validate::{ProblemKind, upload_problem};
use crate::wire::{
    CopyFileBody, CopyFolderBody, CopyFolderResponse, FileDto, FolderDto, PatchFileBody,
    PatchFolderBody,
};
use crate::zipx::extract_zip;
use serde_json::{Value, json};
use std::path::PathBuf;

pub fn need(b: &Backend, r: &str) -> Result<Item> {
    b.resolve(r)
        .ok_or_else(|| not_found(format!("Nothing at {r}")))
}

fn item_json(i: &Item) -> Value {
    match i {
        Item::Folder { folder, path } => json!({
            "type": "folder", "id": folder.id, "path": path, "name": folder.name, "updated_at": folder.updated_at,
        }),
        Item::File { file, path } => json!({
            "type": "file", "id": file.id, "path": path, "name": file.name, "kind": file.kind,
            "size": file.size, "hash": file.hash, "updated_at": file.updated_at,
        }),
    }
}

/// First 16 characters (`YYYY-MM-DDTHH:MM`).
fn minute(ts: &str) -> String {
    ts.chars().take(16).collect()
}

// ---- ls / cat ------------------------------------------------------------------------------

pub fn ls(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[args::flag_s("recursive", 'R'), GUEST],
        None,
        Some(1),
    )?;
    let b = open_backend(ctx, p.str("guest"))?;
    let target = need(&b, p.positionals.first().map_or("/", String::as_str))?;
    let recursive = p.flag("recursive");
    let items: Vec<Item> = match &target {
        Item::File { .. } => vec![target.clone()],
        Item::Folder { folder, .. } if recursive => b.index.walk(&folder.id),
        Item::Folder { folder, .. } => b.index.children(&folder.id),
    };
    let lines: Vec<String> = items
        .iter()
        .map(|i| {
            let label = if recursive || !target.is_folder() {
                i.path()
            } else {
                i.name()
            };
            match i {
                Item::Folder { folder, .. } => {
                    format!("d  {:>8}  {}  {}/", "-", minute(&folder.updated_at), label)
                }
                Item::File { file, .. } => format!(
                    "f  {:>8}  {}  {}",
                    human_size(file.size),
                    minute(&file.updated_at),
                    label
                ),
            }
        })
        .collect();
    let value =
        json!({ "path": target.path(), "items": items.iter().map(item_json).collect::<Vec<_>>() });
    emit(ctx, &value, &lines);
    Ok(())
}

pub fn cat(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[GUEST], Some(1), Some(1))?;
    let b = open_backend(ctx, p.str("guest"))?;
    match need(&b, &p.positionals[0])? {
        Item::File { file, .. } => {
            let bytes = b.read(&file)?;
            ctx.out_bytes(&bytes);
            Ok(())
        }
        folder => Err(usage(format!(
            "{} is a folder; use `folio ls`",
            folder.path()
        ))),
    }
}

// ---- folders -------------------------------------------------------------------------------

/// Find or create (`create`) every folder along `path`.
pub fn ensure_folder(b: &mut Backend, path: &str, create: bool) -> Result<FolderDto> {
    let mut cur = b.index.root().clone();
    for seg in split_path(&normalize_path(path)) {
        if let Some(hit) = b.index.child_folder(&cur.id, seg) {
            cur = hit.clone();
            continue;
        }
        if b.index.child_file(&cur.id, seg).is_some() {
            return Err(conflict(
                "name_conflict",
                format!(
                    "{} is a file, not a folder",
                    join_path(&[&b.index.path_of(&cur.id), seg])
                ),
            ));
        }
        if !create {
            let at = b.index.path_of(&cur.id);
            return Err(not_found(format!(
                "Folder {}/{seg} does not exist (use --mkdir or mkdir -p)",
                if at == "/" { "" } else { &at }
            )));
        }
        if let Some(problem) = name_problem(seg) {
            return Err(conflict("invalid_name", format!("{problem} (\"{seg}\")")));
        }
        cur = b.mkdir(&cur, seg)?;
    }
    Ok(cur)
}

pub fn mkdir(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[args::flag_s("parents", 'p'), GUEST], Some(1), None)?;
    let mut b = open_backend(ctx, p.str("guest"))?;
    b.assert_writable()?;
    let mut made: Vec<String> = Vec::new();
    for path in &p.positionals {
        let norm = normalize_path(path);
        if p.flag("parents") {
            if matches!(b.index.resolve(&norm), Some(Item::File { .. })) {
                return Err(conflict("name_conflict", format!("{norm} is a file")));
            }
            ensure_folder(&mut b, &norm, true)?;
        } else {
            let (parent, name) = (dirname(&norm), basename(&norm));
            if name.is_empty() {
                return Err(usage("mkdir needs a folder name"));
            }
            let parent_folder = ensure_folder(&mut b, &parent, false)?;
            if let Some(problem) = name_problem(&name) {
                return Err(conflict("invalid_name", format!("{problem} (\"{name}\")")));
            }
            if b.index.child_folder(&parent_folder.id, &name).is_some()
                || b.index.child_file(&parent_folder.id, &name).is_some()
            {
                return Err(conflict("name_conflict", format!("{norm} already exists")));
            }
            b.mkdir(&parent_folder, &name)?;
        }
        made.push(norm);
    }
    let created: Vec<Value> = made
        .iter()
        .map(|path| {
            let id = match b.index.resolve(path) {
                Some(Item::Folder { folder, .. }) => Value::String(folder.id),
                _ => Value::Null,
            };
            json!({ "path": path, "id": id })
        })
        .collect();
    let lines: Vec<String> = made.iter().map(|m| format!("created {m}/")).collect();
    emit(ctx, &json!({ "created": created }), &lines);
    Ok(())
}

// ---- push ----------------------------------------------------------------------------------

struct Pending {
    name: String,
    bytes: Vec<u8>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct PushResult {
    pub path: String,
    pub id: String,
    pub action: String,
    pub size: u64,
    pub hash: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub share_url: Option<String>,
}

/// Create or replace one file in `folder`; unchanged content (same SHA-256) is skipped.
pub fn push_bytes(
    b: &mut Backend,
    folder: &FolderDto,
    name: &str,
    bytes: &[u8],
    validate: bool,
) -> Result<PushResult> {
    let hash = sha256(bytes);
    let path = join_path(&[&b.index.path_of(&folder.id), name]);
    let size = bytes.len() as u64;
    let result = |id: &str, action: &str| PushResult {
        path: path.clone(),
        id: id.to_string(),
        action: action.to_string(),
        size,
        hash: hash.clone(),
        share_url: None,
    };
    if b.index.child_folder(&folder.id, name).is_some() {
        return Err(conflict("name_conflict", format!("{path} is a folder")));
    }
    let existing = b.index.child_file(&folder.id, name).cloned();
    if let Some(e) = &existing
        && e.hash == hash
    {
        return Ok(result(&e.id, "unchanged"));
    }
    let limits = b.limits()?;
    if let Some(problem) = upload_problem(name, bytes, validate, &limits) {
        let code = if problem.kind == ProblemKind::Size {
            "file_too_large"
        } else {
            "invalid_content"
        };
        return Err(conflict(code, problem.message));
    }
    if let Some(e) = existing {
        let r = b.replace(&e, bytes)?;
        return Ok(result(
            &r.file.id,
            if r.unchanged { "unchanged" } else { "updated" },
        ));
    }
    let f = b.create(folder, name, bytes)?;
    Ok(result(&f.id, "created"))
}

pub fn push(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[
            args::flag("share"),
            args::flag("edit"),
            args::flag("mkdir"),
            args::flag("no-validate"),
            args::string("label"),
            args::string("expires"),
            GUEST,
        ],
        Some(1),
        None,
    )?;
    let guest = p.str("guest");
    if p.flag("edit") && !p.flag("share") {
        return Err(usage("--edit only applies together with --share"));
    }
    if p.flag("share") && (guest.is_some() || ctx.env_nonempty("FOLIO_SHARE").is_some()) {
        return Err(usage("Guests cannot create share links"));
    }
    let mut locals = p.positionals.clone();
    let mut dest = "/".to_string();
    if locals.len() >= 2 {
        let last = locals.last().unwrap();
        if last != "-" && !ctx.resolve(last).is_file() {
            dest = locals.pop().unwrap();
        }
    }
    let trailing = dest.ends_with('/') || normalize_path(&dest) == "/";

    // Read and check everything before uploading anything.
    let mut pending: Vec<Pending> = Vec::new();
    for local in &locals {
        if local == "-" {
            pending.push(Pending {
                name: String::new(),
                bytes: ctx.read_stdin()?,
            });
            continue;
        }
        let abs = ctx.resolve(local);
        let meta = std::fs::metadata(&abs)
            .map_err(|_| not_found(format!("No such local file: {local}")))?;
        if meta.is_dir() {
            return Err(usage(format!(
                "{local} is a directory; use `folio sync {local} <dest>`"
            )));
        }
        let name = abs
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        pending.push(Pending {
            name,
            bytes: std::fs::read(&abs)?,
        });
    }

    let mut b = open_backend(ctx, guest)?;
    b.assert_writable()?;
    let target = b.resolve(&dest);
    let to_folder = pending.len() > 1 || trailing || matches!(target, Some(Item::Folder { .. }));
    let validate = !p.flag("no-validate");
    let mut results: Vec<PushResult> = Vec::new();

    if to_folder {
        if let Some(Item::File { path, .. }) = &target {
            return Err(conflict(
                "name_conflict",
                format!("{path} is a file, not a folder"),
            ));
        }
        if pending.iter().any(|x| x.name.is_empty()) {
            return Err(usage("Reading from stdin needs a destination file name"));
        }
        let folder = match &target {
            Some(Item::Folder { folder, .. }) => folder.clone(),
            _ => ensure_folder(&mut b, &dest, p.flag("mkdir"))?,
        };
        for x in &pending {
            results.push(push_bytes(&mut b, &folder, &x.name, &x.bytes, validate)?);
        }
    } else {
        let x = &pending[0];
        if let Some(Item::File { file, .. }) = &target {
            let folder =
                b.index.folder(&file.folder_id).cloned().ok_or_else(|| {
                    not_found(format!("Folder of {} is not in the tree", file.name))
                })?;
            results.push(push_bytes(&mut b, &folder, &file.name, &x.bytes, validate)?);
        } else {
            let norm = normalize_path(&dest);
            let folder = ensure_folder(&mut b, &dirname(&norm), p.flag("mkdir"))?;
            results.push(push_bytes(
                &mut b,
                &folder,
                &basename(&norm),
                &x.bytes,
                validate,
            )?);
        }
    }

    if p.flag("share") {
        for r in &mut results {
            let opts = ShareOpts {
                edit: p.flag("edit"),
                label: p.str("label"),
                expires: p.str("expires"),
                fresh: false,
            };
            r.share_url = Some(share_target(&b, &r.id, &opts, Some(ctx))?.url);
        }
    }
    let mut lines = Vec::new();
    for r in &results {
        lines.push(format!("{} {} ({})", r.action, r.path, human_size(r.size)));
        if let Some(u) = &r.share_url {
            lines.push(u.clone());
        }
    }
    emit(ctx, &json!({ "files": results }), &lines);
    Ok(())
}

// ---- pull ----------------------------------------------------------------------------------

pub fn pull(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[args::flag("zip"), GUEST], Some(1), Some(2))?;
    let b = open_backend(ctx, p.str("guest"))?;
    let item = need(&b, &p.positionals[0])?;
    let local: Option<PathBuf> = p.positionals.get(1).map(|l| ctx.resolve(l));
    let file = match &item {
        Item::File { file, .. } => file,
        Item::Folder { folder, path } => return pull_folder(ctx, &b, &p, folder, path, local),
    };
    let mut out = local.clone().unwrap_or_else(|| ctx.resolve(&file.name));
    if local.as_ref().is_some_and(|l| l.is_dir()) {
        out = local.unwrap().join(&file.name);
    }
    if let Some(parent) = out.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::write(&out, b.read(file)?)?;
    let out = out.display().to_string();
    emit_line(
        ctx,
        &json!({ "pulled": [{ "path": item.path(), "local": out, "size": file.size }] }),
        format!("{} -> {out}", item.path()),
    );
    Ok(())
}

fn pull_folder(
    ctx: &mut Ctx,
    b: &Backend,
    p: &args::Parsed,
    folder: &FolderDto,
    path: &str,
    local: Option<PathBuf>,
) -> Result<()> {
    let name = if folder.name.is_empty() {
        "folio"
    } else {
        &folder.name
    };
    if !b.is_guest() {
        let zip = b.client.bytes(
            "GET",
            &format!("/api/folders/{}/zip", folder.id),
            Req::new(),
        )?;
        if p.flag("zip") {
            let out = local.unwrap_or_else(|| ctx.resolve(format!("{name}.zip")));
            std::fs::write(&out, &zip)?;
            let out = out.display().to_string();
            emit_line(
                ctx,
                &json!({ "pulled": [{ "path": path, "local": out, "size": zip.len() }] }),
                format!("{path} -> {out}"),
            );
            return Ok(());
        }
        let dir = local.unwrap_or_else(|| ctx.resolve(name));
        let written = extract_zip(&zip, &dir)?;
        let dir = dir.display().to_string();
        emit_line(
            ctx,
            &json!({ "pulled": written.iter().map(|w| json!({ "local": w.display().to_string() })).collect::<Vec<_>>(), "dir": dir }),
            format!("{path}/ -> {dir} ({} files)", written.len()),
        );
        return Ok(());
    }
    // Guest: the public API has no zip route, so go file by file.
    let dir = local.unwrap_or_else(|| ctx.resolve(name));
    std::fs::create_dir_all(&dir)?;
    let mut written: Vec<Value> = Vec::new();
    let mut count = 0;
    for sub in b.index.walk(&folder.id) {
        let skip = if path == "/" { 1 } else { path.len() + 1 };
        let rel = sub.path().get(skip..).unwrap_or("");
        let mut out = dir.clone();
        for seg in rel.split('/') {
            if seg == ".." || seg == "." || seg.contains('\\') {
                return Err(conflict(
                    "invalid_name",
                    format!("Refusing unsafe path \"{rel}\""),
                ));
            }
            out.push(seg);
        }
        match &sub {
            Item::Folder { .. } => std::fs::create_dir_all(&out)?,
            Item::File { file, path } => {
                if let Some(parent) = out.parent() {
                    std::fs::create_dir_all(parent)?;
                }
                std::fs::write(&out, b.read(file)?)?;
                written.push(
                    json!({ "path": path, "local": out.display().to_string(), "size": file.size }),
                );
                count += 1;
            }
        }
    }
    let dir = dir.display().to_string();
    emit_line(
        ctx,
        &json!({ "pulled": written, "dir": dir }),
        format!("{path}/ -> {dir} ({count} files)"),
    );
    Ok(())
}

// ---- rm / mv / cp --------------------------------------------------------------------------

pub fn rm(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[args::flag_s("recursive", 'r'), GUEST],
        Some(1),
        None,
    )?;
    let mut b = open_backend(ctx, p.str("guest"))?;
    b.assert_writable()?;
    let items = p
        .positionals
        .iter()
        .map(|r| need(&b, r))
        .collect::<Result<Vec<_>>>()?;
    for i in &items {
        if let Item::Folder { folder, path } = i {
            if folder.id == b.index.root_id {
                return Err(usage("Cannot remove the root folder"));
            }
            if !p.flag("recursive") {
                return Err(usage(format!(
                    "{path} is a folder: pass -r to move it to the trash"
                )));
            }
        }
    }
    let mut done: Vec<Value> = Vec::new();
    let mut lines = Vec::new();
    for i in &items {
        b.trash(i)?;
        done.push(json!({ "path": i.path(), "id": i.id() }));
        lines.push(format!("trashed {}", i.path()));
    }
    emit(ctx, &json!({ "trashed": done }), &lines);
    Ok(())
}

/// Where `mv`/`cp` put an item: an existing folder, or a new name inside an existing parent.
fn destination(
    ob: &mut Backend,
    dest_ref: &str,
    as_folder: bool,
    dest: Option<&Item>,
) -> Result<(FolderDto, Option<String>)> {
    if as_folder {
        return match dest {
            Some(Item::Folder { folder, .. }) => Ok((folder.clone(), None)),
            _ => Err(not_found(format!(
                "Destination folder {dest_ref} does not exist"
            ))),
        };
    }
    if let Some(d) = dest {
        return Err(conflict(
            "name_conflict",
            format!("{} already exists", d.path()),
        ));
    }
    let norm = normalize_path(dest_ref);
    let parent = ensure_folder(ob, &dirname(&norm), false)?;
    Ok((parent, Some(basename(&norm))))
}

pub fn mv(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[], Some(2), None)?;
    let mut ob = Backend::open_owner(ctx)?;
    let dest_ref = p.positionals.last().unwrap().clone();
    let srcs = p.positionals[..p.positionals.len() - 1]
        .iter()
        .map(|r| need(&ob, r))
        .collect::<Result<Vec<_>>>()?;
    let dest = ob.resolve(&dest_ref);
    let as_folder =
        srcs.len() > 1 || dest_ref.ends_with('/') || matches!(dest, Some(Item::Folder { .. }));
    let mut moved: Vec<Value> = Vec::new();
    let mut lines = Vec::new();
    for s in &srcs {
        let (parent, new_name) = destination(&mut ob, &dest_ref, as_folder, dest.as_ref())?;
        let name = new_name.unwrap_or_else(|| s.name().to_string());
        match s {
            Item::Folder { folder, .. } => {
                let body = PatchFolderBody {
                    name,
                    parent_id: parent.id.clone(),
                };
                let f: FolderDto = ob.client.json(
                    "PATCH",
                    &format!("/api/folders/{}", folder.id),
                    Req::new().json(serde_json::to_value(body)?),
                )?;
                ob.index.replace_folder(f);
            }
            Item::File { file, .. } => {
                let body = PatchFileBody {
                    name,
                    folder_id: parent.id.clone(),
                };
                let f: FileDto = ob.client.json(
                    "PATCH",
                    &format!("/api/files/{}", file.id),
                    Req::new().json(serde_json::to_value(body)?),
                )?;
                ob.index.remove_file(&file.id);
                ob.index.add_file(f);
            }
        }
        let to = ob.index.path_of(s.id());
        lines.push(format!("{} -> {to}", s.path()));
        moved.push(json!({ "from": s.path(), "to": to }));
    }
    emit(ctx, &json!({ "moved": moved }), &lines);
    Ok(())
}

pub fn cp(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[], Some(2), Some(2))?;
    let mut ob = Backend::open_owner(ctx)?;
    let src = need(&ob, &p.positionals[0])?;
    let dest_ref = &p.positionals[1];
    let dest = ob.resolve(dest_ref);
    let as_folder = dest_ref.ends_with('/') || matches!(dest, Some(Item::Folder { .. }));
    let (parent, name) = destination(&mut ob, dest_ref, as_folder, dest.as_ref())?;
    let to = match &src {
        Item::File { file, .. } => {
            let body = CopyFileBody {
                folder_id: parent.id.clone(),
                name,
            };
            let f: FileDto = ob.client.json(
                "POST",
                &format!("/api/files/{}/copy", file.id),
                Req::new().json(serde_json::to_value(body)?),
            )?;
            ob.index.add_file(f.clone());
            ob.index.path_of(&f.id)
        }
        Item::Folder { folder, .. } => {
            let body = CopyFolderBody {
                parent_id: parent.id.clone(),
                name,
            };
            let r: CopyFolderResponse = ob.client.json(
                "POST",
                &format!("/api/folders/{}/copy", folder.id),
                Req::new().json(serde_json::to_value(body)?),
            )?;
            let first = r.folders.first().ok_or_else(|| {
                crate::error::CliError::new(
                    crate::error::EXIT_SERVER,
                    "bad_response",
                    "The copy response has no folders (server may be older than this CLI)",
                )
            })?;
            join_path(&[&ob.index.path_of(&parent.id), &first.name])
        }
    };
    emit_line(
        ctx,
        &json!({ "copied": { "from": src.path(), "to": to } }),
        format!("{} -> {to}", src.path()),
    );
    Ok(())
}

// ---- open ----------------------------------------------------------------------------------

pub fn app_url(base: &str, path: &str) -> String {
    let segs: Vec<String> = split_path(path)
        .into_iter()
        .map(encode_uri_component)
        .collect();
    format!("{base}/files/{}", segs.join("/"))
}

fn spawn_browser(ctx: &Ctx, url: &str) -> std::io::Result<()> {
    let mut cmd = match ctx.platform.as_str() {
        "darwin" => {
            let mut c = std::process::Command::new("open");
            c.arg(url);
            c
        }
        "windows" => {
            let mut c = std::process::Command::new("cmd");
            c.args(["/c", "start", "", url]);
            c
        }
        _ => {
            let mut c = std::process::Command::new("xdg-open");
            c.arg(url);
            c
        }
    };
    cmd.stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map(|_| ())
}

pub fn open(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[args::flag("browser")], Some(1), Some(1))?;
    let ob = Backend::open_owner(ctx)?;
    let r = &p.positionals[0];
    let item = need(&ob, r)?;
    let url = app_url(&ob.client.base_url, item.path());
    if p.flag("browser") && spawn_browser(ctx, &url).is_err() {
        note(ctx, "Could not start a browser.");
    }
    emit_line(
        ctx,
        &json!({ "path": item.path(), "url": url }),
        url.clone(),
    );
    Ok(())
}
