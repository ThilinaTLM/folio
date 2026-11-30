pub const VERSION: &str = env!("FOLIO_VERSION");
pub const GIT_SHA: &str = env!("FOLIO_GIT_SHA");
/// GitHub `owner/name` that publishes the `cli-v*` releases; taken from `git remote get-url origin` at build time.
pub const DEFAULT_REPO: &str = env!("FOLIO_REPO");

pub fn version_line() -> String {
    format!("folio {VERSION} ({GIT_SHA})")
}
