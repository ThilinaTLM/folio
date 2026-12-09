//! Serde types for the wire shapes the CLI reads and sends. Each struct lists only the fields the CLI uses; unknown
//! fields are ignored. `tests/contract.rs` checks every struct against the JSON Schemas in `cli/contract.json`.
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value};

/// Declares a wire struct plus `fields()`: (name, required), where a field is required unless its type is `Option`.
macro_rules! wire {
    ($(#[$sm:meta])* $name:ident { $( $(#[$fm:meta])* $f:ident : $t:ty ),* $(,)? }) => {
        $(#[$sm])*
        #[derive(Debug, Clone, Serialize, Deserialize)]
        pub struct $name { $( $(#[$fm])* pub $f: $t ),* }
        impl $name {
            pub fn fields() -> Vec<(&'static str, bool)> {
                vec![ $( (stringify!($f), !stringify!($t).starts_with("Option")) ),* ]
            }
        }
    };
}

/// `null` and a missing key differ for fields that are optional *and* nullable (`last_used_at`).
fn double_option<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Option<String>>, D::Error> {
    Ok(Some(Option::<String>::deserialize(d)?))
}

wire!(Limits {
    max_file_bytes: u64,
    max_bundle_bytes: u64,
    max_zip_upload_bytes: u64
});

wire!(User {
    id: String,
    email: String,
    name: String,
    role: String,
    root_folder_id: String,
    created_at: String,
});

wire!(TokenInfo { id: String, name: String, scope: String, expires_at: Option<String> });

wire!(MeResponse { user: User, limits: Limits, token: Option<TokenInfo> });

wire!(FolderDto {
    id: String,
    parent_id: Option<String>,
    name: String,
    updated_at: String,
    /// `quick_shares` for the built-in Quick Shares folder; absent from older servers.
    builtin: Option<String>,
});

wire!(FileDto {
    id: String,
    folder_id: String,
    name: String,
    kind: String,
    hash: String,
    size: u64,
    updated_at: String,
});

wire!(TreeResponse { rev: i64, folders: Vec<FolderDto>, files: Vec<FileDto> });

wire!(ShareDto {
    id: String,
    target_type: String,
    target_id: String,
    permission: String,
    label: Option<String>,
    expires_at: Option<String>,
    token_prefix: String,
    revoked_at: Option<String>,
    created_at: String,
    #[serde(default, deserialize_with = "double_option", skip_serializing_if = "Option::is_none")]
    last_used_at: Option<Option<String>>,
    url: Option<String>,
});

wire!(ListSharesResponse { shares: Vec<ShareDto> });
wire!(CreateShareResponse { share: ShareDto, token: Option<String>, reused: bool });
wire!(ContentSaveResponse {
    file: FileDto,
    unchanged: bool
});
wire!(CopyFolderResponse { folders: Vec<FolderDto>, files: Vec<FileDto> });

wire!(PublicShare { permission: String });
wire!(PublicTree { folders: Vec<FolderDto>, files: Vec<FileDto> });

/// `target` of a public share: the folder or file itself.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Target {
    Folder(FolderDto),
    File(FileDto),
}

wire!(PublicShareResponse { share: PublicShare, target: Target, tree: Option<PublicTree> });

wire!(ErrorBody { code: String, message: String, details: Option<Value> });
wire!(ErrorEnvelope { error: ErrorBody });

// ---- request bodies and queries (checked the other way round: everything sent exists, required is sent) ----

wire!(CreateShareBody {
    target_id: String,
    permission: String,
    label: Option<String>,
    expires_at: Option<String>,
    reuse: bool,
});
wire!(PatchShareBody {
    expires_at: Option<String>
});
wire!(CreateFolderBody {
    parent_id: String,
    name: String
});
wire!(PatchFolderBody {
    name: String,
    parent_id: String
});
wire!(PatchFileBody {
    name: String,
    folder_id: String
});
wire!(CopyFileBody {
    folder_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
});
wire!(CopyFolderBody {
    parent_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
});
wire!(CreateFileQuery {
    folder_id: String,
    name: String
});

/// Serialize a wire value as a JSON object (for `--json` output).
pub fn to_map<T: Serialize>(v: &T) -> Map<String, Value> {
    match serde_json::to_value(v) {
        Ok(Value::Object(m)) => m,
        _ => Map::new(),
    }
}
