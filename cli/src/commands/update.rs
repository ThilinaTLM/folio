use crate::args::{self, parse};
use crate::client::{agent, send};
use crate::ctx::Ctx;
use crate::error::{CliError, EXIT_NOT_FOUND, EXIT_SERVER, Result, conflict};
use crate::output::{emit_line, note};
use crate::util::sha256;
use crate::version::{DEFAULT_REPO, VERSION};
use crate::zipx::read_zip;
use flate2::read::GzDecoder;
use serde::Deserialize;
use serde_json::json;
use std::io::Read;

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    assets: Vec<Asset>,
}

pub fn platform_id(platform: &str, arch: &str) -> String {
    format!("{platform}-{arch}")
}

pub fn archive_name(id: &str) -> String {
    format!(
        "folio-{id}.{}",
        if id.starts_with("windows") {
            "zip"
        } else {
            "tar.gz"
        }
    )
}

/// Parse a `SHA256SUMS` file (`<hex>  <name>` lines) and find the hash of `name`.
pub fn checksum_for(sums: &str, name: &str) -> Option<String> {
    for line in sums.lines() {
        let line = line.trim_end();
        let (Some(hash), Some(rest)) = (line.get(..64), line.get(64..)) else {
            continue;
        };
        if !hash.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
            || !rest.starts_with(char::is_whitespace)
        {
            continue;
        }
        let n = rest.trim_start();
        if n.strip_prefix('*').unwrap_or(n) == name {
            return Some(hash.to_string());
        }
    }
    None
}

/// The executable inside a release archive (`.tar.gz` or `.zip`).
pub fn extract_executable(archive: &[u8], name: &str, exe: &str) -> Result<Vec<u8>> {
    let missing = || CliError::new(EXIT_SERVER, "extract", format!("{name} has no {exe}"));
    if name.ends_with(".zip") {
        return read_zip(archive)?
            .into_iter()
            .find(|e| e.name == exe)
            .map(|e| e.data)
            .ok_or_else(missing);
    }
    let mut tar = tar::Archive::new(GzDecoder::new(archive));
    let entries = tar.entries().map_err(|e| {
        CliError::new(
            EXIT_SERVER,
            "extract",
            format!("Could not extract the archive: {e}"),
        )
    })?;
    for entry in entries {
        let mut entry = entry.map_err(|e| {
            CliError::new(
                EXIT_SERVER,
                "extract",
                format!("Could not extract the archive: {e}"),
            )
        })?;
        let is_exe = entry
            .path()
            .ok()
            .is_some_and(|p| p.to_string_lossy().trim_start_matches("./") == exe);
        if is_exe {
            let mut v = Vec::new();
            entry.read_to_end(&mut v)?;
            return Ok(v);
        }
    }
    Err(missing())
}

fn get(url: &str) -> Result<crate::client::Resp> {
    let headers = [
        ("User-Agent".to_string(), "folio-cli".to_string()),
        (
            "Accept".to_string(),
            "application/vnd.github+json".to_string(),
        ),
    ];
    let res = send(&agent(), "GET", url, &headers, None)
        .map_err(|e| CliError::new(EXIT_SERVER, "network", format!("Cannot reach GitHub: {e}")))?;
    if !(200..300).contains(&res.status) {
        return Err(CliError::new(
            EXIT_SERVER,
            format!("http_{}", res.status),
            format!("GitHub returned {} for {url}", res.status),
        ));
    }
    Ok(res)
}

pub fn update(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    let p = parse(
        argv,
        &[args::flag("check"), args::string("repo")],
        None,
        Some(0),
    )?;
    let repo = p
        .str("repo")
        .or_else(|| ctx.env("FOLIO_CLI_REPO").map(str::to_string))
        .unwrap_or_else(|| DEFAULT_REPO.to_string());
    let releases: Vec<Release> = get(&format!(
        "https://api.github.com/repos/{repo}/releases?per_page=30"
    ))?
    .json()
    .map_err(|e| {
        CliError::new(
            EXIT_SERVER,
            "bad_response",
            format!("Unexpected GitHub response: {e}"),
        )
    })?;
    let rel = releases
        .into_iter()
        .find(|r| r.tag_name.starts_with("cli-v") && !r.draft && !r.prerelease)
        .ok_or_else(|| {
            CliError::new(
                EXIT_NOT_FOUND,
                "not_found",
                format!("No cli-v* release found in {repo}"),
            )
        })?;
    let latest = rel.tag_name["cli-v".len()..].to_string();
    if latest == VERSION {
        emit_line(
            ctx,
            &json!({ "current": VERSION, "latest": latest, "updated": false }),
            format!("folio {VERSION} is up to date."),
        );
        return Ok(());
    }
    if p.flag("check") {
        emit_line(
            ctx,
            &json!({ "current": VERSION, "latest": latest, "updated": false }),
            format!("folio {latest} is available (you have {VERSION}). Run `folio update`."),
        );
        return Ok(());
    }

    let id = platform_id(&ctx.platform, &ctx.arch);
    let name = archive_name(&id);
    let asset = rel.assets.iter().find(|a| a.name == name);
    let sums = rel.assets.iter().find(|a| a.name == "SHA256SUMS");
    let (Some(asset), Some(sums)) = (asset, sums) else {
        return Err(CliError::new(
            EXIT_NOT_FOUND,
            "not_found",
            format!("Release {} has no {name} or SHA256SUMS", rel.tag_name),
        ));
    };
    let sums_text = String::from_utf8_lossy(&get(&sums.browser_download_url)?.bytes()?).to_string();
    let expected = checksum_for(&sums_text, &name)
        .ok_or_else(|| conflict("checksum", format!("SHA256SUMS has no entry for {name}")))?;
    let data = get(&asset.browser_download_url)?.bytes()?;
    if sha256(&data) != expected {
        return Err(conflict(
            "checksum",
            format!("Checksum mismatch for {name}: refusing to install"),
        ));
    }

    let windows = ctx.platform == "windows";
    let exe_name = if windows { "folio.exe" } else { "folio" };
    let fresh = extract_executable(&data, &name, exe_name)?;
    let target = ctx.exe.clone();
    let mut staged = target.clone().into_os_string();
    staged.push(".new");
    let staged = std::path::PathBuf::from(staged);
    std::fs::write(&staged, &fresh)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&staged, std::fs::Permissions::from_mode(0o755))?;
    }
    if windows {
        // A running .exe can be renamed but not overwritten.
        let mut old = target.clone().into_os_string();
        old.push(".old");
        let old = std::path::PathBuf::from(old);
        let _ = std::fs::remove_file(&old);
        std::fs::rename(&target, &old)?;
    }
    std::fs::rename(&staged, &target)?;
    note(ctx, &format!("Updated {}", target.display()));
    emit_line(
        ctx,
        &json!({ "current": VERSION, "latest": latest, "updated": true }),
        format!("Updated folio {VERSION} -> {latest}"),
    );
    Ok(())
}
