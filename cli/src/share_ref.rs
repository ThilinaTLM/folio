use crate::contract;
use crate::error::{Result, usage};
use crate::util::parse_url;

#[derive(Debug, PartialEq, Eq)]
pub struct ShareRef {
    pub token: String,
    /// Origin (and path prefix) of the Folio instance, when the reference was a full link.
    pub base_url: Option<String>,
}

/// Does this value look like a share link or token (so `--share <x>` is guest mode and not `push --share`)?
pub fn looks_like_share_ref(v: &str) -> bool {
    let c = contract::get();
    v.starts_with(&c.share_token_prefix)
        || v.contains(&format!("{}{}", c.share_path_prefix, c.share_token_prefix))
}

/// `https://host/s/fols_…` or a bare `fols_…` token.
pub fn parse_share_ref(v: &str) -> Result<ShareRef> {
    let c = contract::get();
    let s = v.trim();
    if s.starts_with(&c.share_token_prefix) {
        return Ok(ShareRef {
            token: s.to_string(),
            base_url: None,
        });
    }
    if let Ok(u) = parse_url(s)
        && let Some(i) = u.pathname.find(&c.share_path_prefix)
    {
        let token = u.pathname[i + c.share_path_prefix.len()..]
            .split('/')
            .next()
            .unwrap_or("");
        if token.starts_with(&c.share_token_prefix) {
            return Ok(ShareRef {
                token: token.to_string(),
                base_url: Some(format!("{}{}", u.origin, &u.pathname[..i])),
            });
        }
    }
    Err(usage(
        "Not a share link: expected https://host/s/fols_… or a fols_… token",
    ))
}
