use crate::args::{self, parse};
use crate::client::{ApiClient, Req};
use crate::config::{
    Config, clear_config, config_path, load_config, normalize_url, read_stored, save_config,
};
use crate::contract;
use crate::ctx::Ctx;
use crate::error::{Result, usage};
use crate::output::{emit, emit_line};
use crate::wire::MeResponse;
use serde_json::json;

pub fn login(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[args::string("url"), args::string("token")],
        None,
        Some(0),
    )?;
    let stored = read_stored(ctx);
    let mut url = p
        .str("url")
        .or_else(|| ctx.env("FOLIO_URL").map(str::to_string));
    let mut token = p
        .str("token")
        .or_else(|| ctx.env("FOLIO_TOKEN").map(str::to_string));
    if token.as_deref() == Some("-") {
        token = None;
    }
    if token.as_deref().is_none_or(str::is_empty) && !ctx.stdin_is_tty {
        let input = String::from_utf8_lossy(&ctx.read_stdin()?)
            .trim()
            .to_string();
        token = Some(input).filter(|s| !s.is_empty());
    }
    if ctx.stdin_is_tty {
        if url.as_deref().is_none_or(str::is_empty) {
            let hint = stored
                .url
                .as_ref()
                .map(|u| format!(" [{u}]"))
                .unwrap_or_default();
            let answer = ctx.prompt(&format!("Folio URL{hint}: "));
            url = Some(answer.trim().to_string())
                .filter(|s| !s.is_empty())
                .or(stored.url.clone());
        }
        if token.as_deref().is_none_or(str::is_empty) {
            token = Some(
                ctx.prompt("API token (folt_…, created under Account → API tokens): ")
                    .trim()
                    .to_string(),
            );
        }
    }
    let url = url.or(stored.url);
    let Some(url) = url.filter(|s| !s.is_empty()) else {
        return Err(usage(
            "Missing --url (e.g. --url https://folio.example.com)",
        ));
    };
    let Some(token) = token.filter(|s| !s.is_empty()) else {
        return Err(usage(
            "Missing token: pass --token, pipe it on stdin, or answer the prompt",
        ));
    };
    let prefix = &contract::get().api_token_prefix;
    if !token.starts_with(prefix.as_str()) {
        return Err(usage(format!("API tokens start with {prefix}")));
    }
    let url = normalize_url(&url)?;
    let me: MeResponse =
        ApiClient::new(&url, Some(&token), &[]).json("GET", "/api/me", Req::new())?;
    let path = save_config(
        ctx,
        &Config {
            url: url.clone(),
            token,
        },
    )?;
    let path = path.display().to_string();
    let extra = me
        .token
        .as_ref()
        .map(|t| format!(" ({} token \"{}\")", t.scope, t.name))
        .unwrap_or_default();
    emit_line(
        ctx,
        &json!({ "url": url, "user": me.user, "token": me.token, "config": path }),
        format!(
            "Logged in to {url} as {}{extra}. Saved {path}",
            me.user.email
        ),
    );
    Ok(())
}

pub fn logout(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    parse(argv, &[], None, Some(0))?;
    let removed = clear_config(ctx);
    let path = config_path(ctx).display().to_string();
    let text = if removed {
        format!("Removed {path}")
    } else {
        "Not logged in.".to_string()
    };
    emit_line(ctx, &json!({ "logged_out": removed, "config": path }), text);
    Ok(())
}

pub fn whoami(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    parse(argv, &[], None, Some(0))?;
    let cfg = load_config(ctx)?;
    let me: MeResponse =
        ApiClient::new(&cfg.url, Some(&cfg.token), &[]).json("GET", "/api/me", Req::new())?;
    let token_line = match &me.token {
        Some(t) => format!(
            "token: {} ({}){}",
            t.name,
            t.scope,
            t.expires_at
                .as_ref()
                .map_or(", no expiry".to_string(), |e| format!(", expires {e}"))
        ),
        None => "token: none (session)".to_string(),
    };
    let lines = [
        format!(
            "{} <{}> ({}) at {}",
            me.user.name, me.user.email, me.user.role, cfg.url
        ),
        token_line,
    ];
    emit(
        ctx,
        &json!({ "url": cfg.url, "user": me.user, "token": me.token, "limits": me.limits }),
        &lines,
    );
    Ok(())
}
