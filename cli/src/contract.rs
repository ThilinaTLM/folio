//! Constants from `cli/contract.json` (generated from `shared/`). `build.rs` embeds the `constants` object; the
//! schemas are only read by the contract tests.
use serde::Deserialize;
use std::collections::HashMap;
use std::sync::OnceLock;

use crate::wire::Limits;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub struct Constants {
    pub api_token_prefix: String,
    pub share_token_prefix: String,
    pub share_path_prefix: String,
    pub csrf_header: String,
    pub max_name_length: usize,
    pub quick_shares_folder_name: String,
    pub quick_share_expiry_days: i64,
    pub id_prefixes: Vec<String>,
    /// Extension (lowercase, with dot) → file kind.
    pub extension_kinds: HashMap<String, String>,
    pub default_limits: Limits,
    /// Server error code → HTTP status; its keys are the codes of the error envelope.
    pub error_status: HashMap<String, u16>,
}

static CONSTANTS: OnceLock<Constants> = OnceLock::new();

pub fn get() -> &'static Constants {
    CONSTANTS.get_or_init(|| {
        serde_json::from_str(include_str!(concat!(env!("OUT_DIR"), "/constants.json")))
            .expect("cli/contract.json constants are malformed")
    })
}
