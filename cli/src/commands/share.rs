use crate::args::{self, parse};
use crate::backend::Backend;
use crate::client::Req;
use crate::commands::quick;
use crate::contract;
use crate::ctx::Ctx;
use crate::error::{CliError, EXIT_CONFLICT, Result, not_found, usage};
use crate::names::is_id;
use crate::output::{emit, emit_line, note};
use crate::util::{now_millis, parse_expires};
use crate::wire::{CreateShareBody, CreateShareResponse, ListSharesResponse, ShareDto, to_map};
use serde_json::{Value, json};

#[derive(Default)]
pub struct ShareOpts {
    pub edit: bool,
    pub label: Option<String>,
    pub expires: Option<String>,
    pub fresh: bool,
}

pub struct ShareResult {
    pub share: ShareDto,
    pub url: String,
    pub reused: bool,
}

/// Create a share, or reuse the active one with the same permission. Always yields a full link or fails.
pub fn share_target(
    b: &Backend,
    target_id: &str,
    o: &ShareOpts,
    ctx: Option<&mut Ctx>,
) -> Result<ShareResult> {
    let expires_at = match &o.expires {
        Some(e) => Some(parse_expires(e, now_millis())?),
        None => None,
    };
    share_with(b, target_id, o, expires_at, ctx)
}

/// Like `share_target`, with the expiry already resolved (`o.expires` only drives the "reused" note).
pub fn share_with(
    b: &Backend,
    target_id: &str,
    o: &ShareOpts,
    expires_at: Option<String>,
    ctx: Option<&mut Ctx>,
) -> Result<ShareResult> {
    let body = CreateShareBody {
        target_id: target_id.to_string(),
        permission: if o.edit { "edit" } else { "view" }.into(),
        label: o.label.clone(),
        expires_at,
        reuse: !o.fresh,
    };
    let res: CreateShareResponse = b.client.json(
        "POST",
        "/api/shares",
        Req::new().json(serde_json::to_value(body)?),
    )?;
    let url = match (&res.share.url, &res.token) {
        (Some(u), _) => Some(u.clone()),
        (None, Some(t)) if !t.is_empty() => Some(format!(
            "{}{}{t}",
            b.client.base_url,
            contract::get().share_path_prefix
        )),
        _ => None,
    }
    .filter(|u| !u.is_empty());
    let Some(url) = url else {
        return Err(CliError::new(
            EXIT_CONFLICT,
            "share_url_unavailable",
            format!(
                "A {} link already exists for this item ({}) but its URL cannot be shown (created before links were stored, or hidden from read-only tokens). Run again with --new to create a fresh link.",
                res.share.permission, res.share.id
            ),
        ));
    };
    if res.reused
        && (o.label.is_some() || o.expires.is_some())
        && let Some(ctx) = ctx
    {
        note(
            ctx,
            "Reused the existing link; --label/--expires apply only to new links (use --new).",
        );
    }
    Ok(ShareResult {
        share: res.share,
        url,
        reused: res.reused,
    })
}

pub fn share(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[
            args::flag("edit"),
            args::string("expires"),
            args::string("label"),
            args::flag("new"),
            args::flag("remote"),
        ],
        Some(1),
        Some(1),
    )?;
    let target = &p.positionals[0];
    if let Some(local) = quick::local_target(ctx, target, p.flag("remote"))? {
        return quick::quick_share(ctx, &p, &local);
    }
    let ob = Backend::open_owner(ctx)?;
    let item = ob
        .resolve(target)
        .ok_or_else(|| not_found(format!("Nothing at {target}")))?;
    let r = share_target(
        &ob,
        item.id(),
        &ShareOpts {
            edit: p.flag("edit"),
            label: p.str("label"),
            expires: p.str("expires"),
            fresh: p.flag("new"),
        },
        Some(ctx),
    )?;
    emit_line(
        ctx,
        &json!({ "path": item.path(), "url": r.url, "reused": r.reused, "share": r.share }),
        r.url.clone(),
    );
    Ok(())
}

pub fn shares(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[args::flag("quick")], None, Some(1))?;
    let ob = Backend::open_owner(ctx)?;
    let mut req = Req::new();
    let mut only: Option<std::collections::HashSet<String>> = None;
    if p.flag("quick") {
        if !p.positionals.is_empty() {
            return Err(usage("--quick takes no path"));
        }
        // Never creates the folder: no folder means no quick shares.
        let ids: Vec<String> = match quick::find_folder(&ob) {
            Some(f) => std::iter::once(f.id.clone())
                .chain(ob.index.walk(&f.id).iter().map(|i| i.id().to_string()))
                .collect(),
            None => vec![],
        };
        only = Some(ids.into_iter().collect());
    } else if let Some(t) = p.positionals.first().filter(|s| !s.is_empty()) {
        let item = ob
            .resolve(t)
            .ok_or_else(|| not_found(format!("Nothing at {t}")))?;
        req = req.query("target", item.id());
    }
    let res: ListSharesResponse = ob.client.json("GET", "/api/shares", req)?;
    let mut rows: Vec<Value> = Vec::new();
    let mut text: Vec<String> = Vec::new();
    for s in res
        .shares
        .iter()
        .filter(|s| only.as_ref().is_none_or(|o| o.contains(&s.target_id)))
    {
        let path = ob.index.path_of(&s.target_id);
        text.push(
            [
                s.id.clone(),
                format!("{:<4}", s.permission),
                path.clone(),
                s.expires_at
                    .as_ref()
                    .map_or("no expiry".to_string(), |e| format!("expires {e}")),
                s.url
                    .clone()
                    .unwrap_or_else(|| "(link not recoverable)".into()),
            ]
            .join("  "),
        );
        let mut m = to_map(s);
        m.insert("path".into(), Value::String(path));
        rows.push(Value::Object(m));
    }
    if text.is_empty() {
        text.push("No shares.".into());
    }
    emit(ctx, &json!({ "shares": rows }), &text);
    Ok(())
}

pub fn unshare(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(argv, &[], Some(1), Some(1))?;
    let id = &p.positionals[0];
    if !is_id('s', id) {
        return Err(usage("unshare takes a share id (s_…); see `folio shares`"));
    }
    let ob = Backend::open_owner(ctx)?;
    ob.client
        .none("DELETE", &format!("/api/shares/{id}"), Req::new())?;
    emit_line(ctx, &json!({ "revoked": id }), format!("revoked {id}"));
    Ok(())
}
