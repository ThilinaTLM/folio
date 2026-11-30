//! Read zip archives (stored or deflated entries) through the central directory, and extract them safely.
use crate::error::{CliError, EXIT_SERVER, Result};
use flate2::read::DeflateDecoder;
use std::io::Read;
use std::path::{Path, PathBuf};

pub struct ZipEntry {
    pub name: String,
    pub data: Vec<u8>,
    pub is_dir: bool,
}

fn bad(m: &str) -> CliError {
    CliError::new(EXIT_SERVER, "bad_zip", format!("Cannot read the zip: {m}"))
}

fn u16_at(b: &[u8], p: usize) -> Result<usize> {
    b.get(p..p + 2)
        .map(|s| u16::from_le_bytes([s[0], s[1]]) as usize)
        .ok_or_else(|| bad("truncated"))
}
fn u32_at(b: &[u8], p: usize) -> Result<usize> {
    b.get(p..p + 4)
        .map(|s| u32::from_le_bytes([s[0], s[1], s[2], s[3]]) as usize)
        .ok_or_else(|| bad("truncated"))
}

pub fn read_zip(b: &[u8]) -> Result<Vec<ZipEntry>> {
    let lowest = b.len().saturating_sub(22 + 65535);
    let eocd = (lowest..=b.len().saturating_sub(22))
        .rev()
        .find(|&i| b.len() >= 22 && u32_at(b, i).is_ok_and(|v| v == 0x06054b50))
        .ok_or_else(|| bad("no end-of-archive record"))?;
    let count = u16_at(b, eocd + 10)?;
    let mut p = u32_at(b, eocd + 16)?;
    let mut out = Vec::new();
    for _ in 0..count {
        if u32_at(b, p)? != 0x02014b50 {
            return Err(bad("bad central directory"));
        }
        let method = u16_at(b, p + 10)?;
        let csize = u32_at(b, p + 20)?;
        let name_len = u16_at(b, p + 28)?;
        let extra_len = u16_at(b, p + 30)?;
        let comment_len = u16_at(b, p + 32)?;
        let local = u32_at(b, p + 42)?;
        let name_bytes = b
            .get(p + 46..p + 46 + name_len)
            .ok_or_else(|| bad("truncated"))?;
        let name = String::from_utf8_lossy(name_bytes).to_string();
        p += 46 + name_len + extra_len + comment_len;
        if u32_at(b, local)? != 0x04034b50 {
            return Err(bad("bad local header"));
        }
        let start = local + 30 + u16_at(b, local + 26)? + u16_at(b, local + 28)?;
        let raw = b
            .get(start..start + csize)
            .ok_or_else(|| bad("truncated entry"))?;
        let data = match method {
            0 => raw.to_vec(),
            8 => {
                let mut v = Vec::new();
                DeflateDecoder::new(raw)
                    .read_to_end(&mut v)
                    .map_err(|e| bad(&e.to_string()))?;
                v
            }
            m => return Err(bad(&format!("unsupported compression method {m}"))),
        };
        let is_dir = name.ends_with('/');
        out.push(ZipEntry { name, data, is_dir });
    }
    Ok(out)
}

/// Extract into `dir`, refusing entries that would land outside it. Returns the written file paths.
pub fn extract_zip(buf: &[u8], dir: &Path) -> Result<Vec<PathBuf>> {
    let root = crate::util::resolve(Path::new(""), dir);
    let mut written = Vec::new();
    std::fs::create_dir_all(&root)?;
    for e in read_zip(buf)? {
        let target = crate::util::resolve(&root, &e.name);
        if target != root && !target.starts_with(&root) {
            return Err(bad(&format!("unsafe path \"{}\"", e.name)));
        }
        if e.is_dir {
            std::fs::create_dir_all(&target)?;
            continue;
        }
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(&target, &e.data)?;
        written.push(target);
    }
    Ok(written)
}
