use crate::ctx::Ctx;
use crate::error::{Result, auth_error};
use crate::util::parse_url;
use serde_json::{Value, json};
use std::path::PathBuf;

pub struct Config {
    pub url: String,
    pub token: String,
}

#[derive(Default)]
pub struct Stored {
    pub url: Option<String>,
    pub token: Option<String>,
}

pub fn config_path(ctx: &Ctx) -> PathBuf {
    ctx.config_dir().join("config.json")
}

/// `https://host/prefix/` → `https://host/prefix`.
pub fn normalize_url(input: &str) -> Result<String> {
    let u = parse_url(input)?;
    Ok(format!("{}{}", u.origin, u.pathname.trim_end_matches('/')))
}

pub fn read_stored(ctx: &Ctx) -> Stored {
    let Ok(text) = std::fs::read_to_string(config_path(ctx)) else {
        return Stored::default();
    };
    let Ok(v) = serde_json::from_str::<Value>(&text) else {
        return Stored::default();
    };
    let get = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);
    Stored {
        url: get("url"),
        token: get("token"),
    }
}

/// Stored config with `FOLIO_URL` / `FOLIO_TOKEN` overrides. Raises an auth error (exit 3) when incomplete.
pub fn load_config(ctx: &Ctx) -> Result<Config> {
    let stored = read_stored(ctx);
    let url = ctx
        .env_nonempty("FOLIO_URL")
        .map(str::to_string)
        .or(stored.url)
        .filter(|s| !s.is_empty());
    let token = ctx
        .env_nonempty("FOLIO_TOKEN")
        .map(str::to_string)
        .or(stored.token)
        .filter(|s| !s.is_empty());
    match (url, token) {
        (Some(url), Some(token)) => Ok(Config {
            url: normalize_url(&url)?,
            token,
        }),
        _ => Err(auth_error(
            "Not logged in. Run `folio login` (or set FOLIO_URL and FOLIO_TOKEN).",
        )),
    }
}

/// Write the config with mode 0600 (directory 0700). Returns its path.
pub fn save_config(ctx: &Ctx, cfg: &Config) -> Result<PathBuf> {
    let path = config_path(ctx);
    let dir = path.parent().unwrap().to_path_buf();
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(&dir)?;
    let text = serde_json::to_string_pretty(&json!({ "url": cfg.url, "token": cfg.token }))? + "\n";
    write_private(&path, text.as_bytes())?;
    Ok(path)
}

/// Create or truncate `path` with mode 0600 on Unix (also when it already exists).
pub fn write_private(path: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut opts, 0o600);
    opts.open(path)?.write_all(bytes)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn clear_config(ctx: &Ctx) -> bool {
    let path = config_path(ctx);
    std::fs::read(&path).is_ok() && std::fs::remove_file(&path).is_ok()
}
