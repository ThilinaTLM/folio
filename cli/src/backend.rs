//! What `ls`, `cat`, `pull`, `push`, `mkdir` and `rm` need, for the owner or for a share-link guest.
use crate::client::{ApiClient, Req};
use crate::config::{load_config, normalize_url, read_stored, write_private};
use crate::contract;
use crate::ctx::Ctx;
use crate::error::{CliError, EXIT_SERVER, Result, forbidden, usage};
use crate::share_ref::parse_share_ref;
use crate::tree::{Item, TreeIndex};
use crate::util::sha256;
use crate::wire::*;
use serde_json::json;

pub enum Mode {
    Owner {
        me: Option<Box<MeResponse>>,
    },
    Guest {
        token: String,
        permission: String,
        single_file: bool,
    },
}

pub struct Backend {
    pub client: ApiClient,
    pub index: TreeIndex,
    pub mode: Mode,
}

fn tree_cache_path(ctx: &Ctx, url: &str, token: &str) -> std::path::PathBuf {
    let h = sha256(format!("{url}\n{token}").as_bytes());
    ctx.cache_dir().join(format!("tree-{}.json", &h[..16]))
}

fn read_tree_cache(path: &std::path::Path) -> Option<(String, TreeResponse)> {
    let raw: serde_json::Value = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    let etag = raw.get("etag")?.as_str()?.to_string();
    let tree = serde_json::from_value(raw.get("tree")?.clone()).ok()?;
    Some((etag, tree))
}

impl Backend {
    /// The owner's tree, revalidated against the cached copy with `If-None-Match`.
    pub fn open_owner(ctx: &Ctx) -> Result<Backend> {
        let cfg = load_config(ctx)?;
        let client = ApiClient::new(&cfg.url, Some(&cfg.token), &[]);
        let cache_path = tree_cache_path(ctx, &cfg.url, &cfg.token);
        let cached = read_tree_cache(&cache_path);
        let mut req = Req::new().allow(304);
        if let Some((etag, _)) = &cached {
            req = req.header("If-None-Match", etag.clone());
        }
        let res = client.request("GET", "/api/tree", req)?;
        let tree = match cached {
            Some((_, tree)) if res.status == 304 => tree,
            _ => {
                let etag = res.etag.clone();
                let tree: TreeResponse = res.json().map_err(|_| {
                    CliError::new(
                        EXIT_SERVER,
                        "bad_response",
                        "Unexpected /api/tree response (server may be older than this CLI)",
                    )
                })?;
                let etag = etag.unwrap_or_else(|| format!("\"{}\"", tree.rev));
                // The cache is optional.
                if let Some(dir) = cache_path.parent() {
                    let _ = std::fs::create_dir_all(dir);
                }
                let _ = write_private(
                    &cache_path,
                    json!({ "etag": etag, "tree": &tree })
                        .to_string()
                        .as_bytes(),
                );
                tree
            }
        };
        let root = tree
            .folders
            .iter()
            .find(|f| f.parent_id.is_none())
            .ok_or_else(|| {
                CliError::new(EXIT_SERVER, "bad_response", "The tree has no root folder")
            })?;
        let index = TreeIndex::new(&root.id.clone(), tree.folders, tree.files);
        Ok(Backend {
            client,
            index,
            mode: Mode::Owner { me: None },
        })
    }

    /// Opens a share from a link or token; registers the token for redaction.
    pub fn open_guest(ctx: &mut Ctx, share_arg: &str) -> Result<Backend> {
        let r = parse_share_ref(share_arg)?;
        ctx.secrets.push(r.token.clone());
        let base = match r.base_url {
            Some(b) => Some(b),
            None => ctx
                .env_nonempty("FOLIO_URL")
                .map(str::to_string)
                .or_else(|| read_stored(ctx).url)
                .filter(|s| !s.is_empty()),
        };
        let base = base.ok_or_else(|| {
            usage("A bare share token needs the server URL: pass the full link, or set FOLIO_URL")
        })?;
        // No Authorization header: guests never send the account token.
        let client = ApiClient::new(&normalize_url(&base)?, None, &ctx.secrets);
        let data: PublicShareResponse =
            client.json("GET", &format!("/api/public/{}", r.token), Req::new())?;
        let permission = data.share.permission;
        match data.target {
            Target::Folder(root) => {
                let tree = data.tree.unwrap_or(PublicTree {
                    folders: vec![],
                    files: vec![],
                });
                let mut folders = vec![root.clone()];
                folders.extend(tree.folders);
                let index = TreeIndex::new(&root.id, folders, tree.files);
                Ok(Backend {
                    client,
                    index,
                    mode: Mode::Guest {
                        token: r.token,
                        permission,
                        single_file: false,
                    },
                })
            }
            Target::File(mut file) => {
                let root_id = format!("d_{}", "0".repeat(26));
                let root = FolderDto {
                    id: root_id.clone(),
                    parent_id: None,
                    name: String::new(),
                    updated_at: file.updated_at.clone(),
                    builtin: None,
                };
                file.folder_id = root_id.clone();
                let index = TreeIndex::new(&root_id, vec![root], vec![file]);
                Ok(Backend {
                    client,
                    index,
                    mode: Mode::Guest {
                        token: r.token,
                        permission,
                        single_file: true,
                    },
                })
            }
        }
    }

    pub fn is_guest(&self) -> bool {
        matches!(self.mode, Mode::Guest { .. })
    }

    pub fn resolve(&self, r: &str) -> Option<Item> {
        let hit = self.index.resolve(r);
        // A single-file share has no folder to name: `/` means the file.
        if let (
            Mode::Guest {
                single_file: true, ..
            },
            Some(Item::Folder { folder, .. }),
        ) = (&self.mode, &hit)
            && folder.id == self.index.root_id
        {
            let file = (*self.index.all_files().first()?).clone();
            return Some(Item::File {
                path: format!("/{}", file.name),
                file,
            });
        }
        hit
    }

    /// Guest only: `view` links refuse writes.
    pub fn assert_writable(&self) -> Result<()> {
        if let Mode::Guest { permission, .. } = &self.mode
            && permission != "edit"
        {
            return Err(forbidden(
                "This share link is view-only: writing needs an edit link",
            ));
        }
        Ok(())
    }

    fn get_me(&mut self) -> Result<&MeResponse> {
        if let Mode::Owner { me } = &mut self.mode {
            if me.is_none() {
                *me = Some(Box::new(self.client.json("GET", "/api/me", Req::new())?));
            }
            return Ok(me.as_ref().unwrap());
        }
        unreachable!("get_me is only called for the owner")
    }

    /// Owner only: refuse before any write when the token is read-only.
    pub fn assert_token_writable(&mut self) -> Result<()> {
        if self.is_guest() {
            return Ok(());
        }
        if let Some(t) = &self.get_me()?.token
            && t.scope == "read"
        {
            return Err(forbidden(
                "This token is read-only: writing needs a write token",
            ));
        }
        Ok(())
    }

    pub fn limits(&mut self) -> Result<Limits> {
        if self.is_guest() {
            return Ok(contract::get().default_limits.clone());
        }
        Ok(self.get_me()?.limits.clone())
    }

    fn path(&self, tail: &str, owner: &str) -> String {
        match &self.mode {
            Mode::Guest { token, .. } => format!("/api/public/{token}{tail}"),
            Mode::Owner { .. } => owner.to_string(),
        }
    }

    pub fn read(&self, file: &FileDto) -> Result<Vec<u8>> {
        let p = self.path(
            &format!("/files/{}/content", file.id),
            &format!("/api/files/{}/content", file.id),
        );
        self.client.bytes("GET", &p, Req::new())
    }

    fn single_file(&self) -> bool {
        matches!(
            self.mode,
            Mode::Guest {
                single_file: true,
                ..
            }
        )
    }

    pub fn create(&mut self, folder: &FolderDto, name: &str, bytes: &[u8]) -> Result<FileDto> {
        self.assert_writable()?;
        if self.single_file() {
            return Err(forbidden(
                "This link shares a single file: it cannot hold new files",
            ));
        }
        let q = CreateFileQuery {
            folder_id: folder.id.clone(),
            name: name.to_string(),
        };
        let req = Req::new()
            .query("folder_id", q.folder_id)
            .query("name", q.name)
            .octets(bytes);
        let file: FileDto = self
            .client
            .json("POST", &self.path("/files", "/api/files"), req)?;
        self.index.add_file(file.clone());
        Ok(file)
    }

    pub fn replace(&mut self, file: &FileDto, bytes: &[u8]) -> Result<ContentSaveResponse> {
        self.assert_writable()?;
        let p = self.path(
            &format!("/files/{}/content", file.id),
            &format!("/api/files/{}/content", file.id),
        );
        let res: ContentSaveResponse = self.client.json("PUT", &p, Req::new().octets(bytes))?;
        self.index.add_file(res.file.clone());
        Ok(res)
    }

    pub fn mkdir(&mut self, parent: &FolderDto, name: &str) -> Result<FolderDto> {
        self.assert_writable()?;
        if self.single_file() {
            return Err(forbidden("This link shares a single file"));
        }
        let body = CreateFolderBody {
            parent_id: parent.id.clone(),
            name: name.to_string(),
        };
        let f: FolderDto = self.client.json(
            "POST",
            &self.path("/folders", "/api/folders"),
            Req::new().json(serde_json::to_value(body)?),
        )?;
        self.index.add_folder(f.clone());
        Ok(f)
    }

    pub fn trash(&mut self, item: &Item) -> Result<()> {
        self.assert_writable()?;
        if self.single_file() {
            return Err(forbidden("This link shares a single file"));
        }
        match item {
            Item::File { file, .. } => {
                let p = self.path(
                    &format!("/files/{}", file.id),
                    &format!("/api/files/{}", file.id),
                );
                self.client.none("DELETE", &p, Req::new())?;
                self.index.remove_file(&file.id);
            }
            Item::Folder { folder, .. } => {
                if self.is_guest() && folder.id == self.index.root_id {
                    return Err(forbidden("The shared folder itself cannot be deleted"));
                }
                let p = self.path(
                    &format!("/folders/{}", folder.id),
                    &format!("/api/folders/{}", folder.id),
                );
                self.client.none("DELETE", &p, Req::new())?;
                self.index.remove_folder(&folder.id);
            }
        }
        Ok(())
    }
}

/// The guest reference given by `--share`/`FOLIO_SHARE`, if any.
pub fn guest_ref(opt: Option<String>, ctx: &Ctx) -> Option<String> {
    opt.filter(|s| !s.is_empty())
        .or_else(|| ctx.env_nonempty("FOLIO_SHARE").map(str::to_string))
}

pub fn open_backend(ctx: &mut Ctx, share: Option<String>) -> Result<Backend> {
    match guest_ref(share, ctx) {
        Some(r) => Backend::open_guest(ctx, &r),
        None => Backend::open_owner(ctx),
    }
}
