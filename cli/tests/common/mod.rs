//! A tiny in-memory Folio served over loopback HTTP (enough of the API for the CLI flows), and a test harness.
#![allow(dead_code)]
use folio::Ctx;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap};
use std::io::{Cursor, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tiny_http::{Header, Response, Server};

const TS: &str = "2026-01-01T00:00:00.000Z";

#[derive(Clone)]
pub struct Call {
    pub method: String,
    /// Path and query.
    pub path: String,
    /// Header names are lowercased.
    pub headers: HashMap<String, String>,
}

struct D {
    id: String,
    parent_id: Option<String>,
    name: String,
    builtin: Option<String>,
}
struct F {
    id: String,
    folder_id: String,
    name: String,
    bytes: Vec<u8>,
}

pub struct State {
    root_id: String,
    folders: BTreeMap<String, D>,
    files: BTreeMap<String, F>,
    pub shares: Vec<Value>,
    pub rev: u64,
    pub calls: Vec<Call>,
    /// `read` tokens are refused on writes.
    pub scope: String,
    pub share_token: String,
    pub share_permission: String,
    pub share_root_id: String,
    /// Return `url: null` on reuse hits, like a share made before links were stored.
    pub hide_url_on_reuse: bool,
    /// Body of `GET /api/folders/:id/zip`.
    pub zip_body: Vec<u8>,
    counter: u64,
    base: String,
    token: String,
}

fn sha_hex(b: &[u8]) -> String {
    Sha256::digest(b)
        .iter()
        .map(|x| format!("{x:02x}"))
        .collect()
}

impl State {
    fn next_id(&mut self, p: char) -> String {
        self.counter += 1;
        format!("{p}_{:026}", self.counter)
    }
    fn dto(&self, d: &D) -> Value {
        json!({
            "id": d.id, "parent_id": d.parent_id, "name": d.name, "description": null, "color": null,
            "icon": null, "pinned_at": null, "sort": null, "builtin": d.builtin, "created_at": TS, "updated_at": TS,
        })
    }
    fn fdto(&self, f: &F) -> Value {
        json!({
            "id": f.id, "folder_id": f.folder_id, "name": f.name,
            "kind": if f.name.ends_with(".md") { "markdown" } else { "file" },
            "hash": sha_hex(&f.bytes), "size": f.bytes.len(), "content_type": "text/plain",
            "description": null, "pinned_at": null, "created_at": TS, "updated_at": TS,
            "updated_by_user_id": null, "updated_by_share_id": null,
        })
    }
    fn in_subtree(&self, id: &str, root: &str) -> bool {
        let mut cur = Some(id.to_string());
        while let Some(c) = cur {
            if c == root {
                return true;
            }
            cur = self.folders.get(&c).and_then(|d| d.parent_id.clone());
        }
        false
    }
    pub fn add_folder(&mut self, parent: &str, name: &str) -> String {
        let id = self.next_id('d');
        self.folders.insert(
            id.clone(),
            D {
                id: id.clone(),
                parent_id: Some(parent.into()),
                name: name.into(),
                builtin: None,
            },
        );
        self.rev += 1;
        id
    }
    pub fn add_file(&mut self, folder: &str, name: &str, text: &str) -> String {
        let id = self.next_id('f');
        self.files.insert(
            id.clone(),
            F {
                id: id.clone(),
                folder_id: folder.into(),
                name: name.into(),
                bytes: text.as_bytes().to_vec(),
            },
        );
        self.rev += 1;
        id
    }
}

struct Reply {
    status: u16,
    headers: Vec<(&'static str, String)>,
    body: Vec<u8>,
}

fn json_reply(body: Value, status: u16) -> Reply {
    Reply {
        status,
        headers: vec![("Content-Type", "application/json".into())],
        body: body.to_string().into_bytes(),
    }
}
fn err(status: u16, code: &str, message: &str) -> Reply {
    json_reply(
        json!({ "error": { "code": code, "message": message } }),
        status,
    )
}
fn bytes_reply(body: Vec<u8>) -> Reply {
    Reply {
        status: 200,
        headers: vec![],
        body,
    }
}

fn query_of(path: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    if let Some((_, q)) = path.split_once('?') {
        for kv in q.split('&') {
            let (k, v) = kv.split_once('=').unwrap_or((kv, ""));
            out.insert(decode(k), decode(v));
        }
    }
    out
}

fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 3 <= b.len() => {
                out.push(u8::from_str_radix(&s[i + 1..i + 3], 16).unwrap_or(b'?'));
                i += 2;
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn handle(
    st: &mut State,
    method: &str,
    full_path: &str,
    headers: &HashMap<String, String>,
    body: &[u8],
) -> Reply {
    st.calls.push(Call {
        method: method.into(),
        path: full_path.into(),
        headers: headers.clone(),
    });
    let path = full_path.split('?').next().unwrap();
    let q = query_of(full_path);
    if path.starts_with("/api/public/") {
        return public(st, method, path, &q, body);
    }
    if headers.get("authorization") != Some(&format!("Bearer {}", st.token)) {
        return err(401, "unauthorized", "Sign in");
    }
    if method != "GET" && !headers.contains_key("x-folio-client") {
        return err(403, "csrf", "Missing header");
    }
    if method != "GET" && st.scope == "read" {
        return err(403, "forbidden", "Read-only token");
    }
    if path == "/api/me" {
        return json_reply(
            json!({
                "user": {
                    "id": format!("u_{:026}", 1), "email": "a@b.c", "name": "Ann", "role": "member",
                    "root_folder_id": st.root_id, "created_at": TS,
                },
                "limits": { "max_file_bytes": 1000, "max_bundle_bytes": 5000, "max_zip_upload_bytes": 5000 },
                "token": { "id": format!("k_{:026}", 1), "name": "laptop", "scope": st.scope, "expires_at": null },
            }),
            200,
        );
    }
    if path == "/api/tree" && method == "GET" {
        let etag = format!("\"{}\"", st.rev);
        if headers.get("if-none-match") == Some(&etag) {
            return Reply {
                status: 304,
                headers: vec![("ETag", etag)],
                body: vec![],
            };
        }
        let mut r = json_reply(
            json!({
                "rev": st.rev,
                "folders": st.folders.values().map(|d| st.dto(d)).collect::<Vec<_>>(),
                "files": st.files.values().map(|f| st.fdto(f)).collect::<Vec<_>>(),
                "shares": [],
            }),
            200,
        );
        r.headers.push(("ETag", etag));
        return r;
    }
    if path == "/api/folders/quick-shares" && method == "POST" {
        let root = st.root_id.clone();
        let found = st
            .folders
            .values()
            .find(|d| d.builtin.is_some())
            .map(|d| d.id.clone());
        let (id, status) = match found {
            Some(id) => (id, 200),
            None => {
                let id = st.add_folder(&root, "Quick Shares");
                st.folders.get_mut(&id).unwrap().builtin = Some("quick_shares".into());
                (id, 201)
            }
        };
        return json_reply(st.dto(&st.folders[&id]), status);
    }
    if path == "/api/folders" && method == "POST" {
        let b: Value = serde_json::from_slice(body).unwrap();
        let id = st.add_folder(
            b["parent_id"].as_str().unwrap(),
            b["name"].as_str().unwrap(),
        );
        return json_reply(st.dto(&st.folders[&id]), 201);
    }
    if path == "/api/files" && method == "POST" {
        let id = st.add_file(&q["folder_id"], &q["name"], "");
        st.files.get_mut(&id).unwrap().bytes = body.to_vec();
        return json_reply(st.fdto(&st.files[&id]), 201);
    }
    if let Some(id) = path
        .strip_prefix("/api/files/")
        .and_then(|r| r.strip_suffix("/content"))
    {
        let Some(f) = st.files.get_mut(id) else {
            return err(404, "not_found", "File not found");
        };
        if method == "GET" {
            return bytes_reply(f.bytes.clone());
        }
        let same = f.bytes == body;
        f.bytes = body.to_vec();
        if !same {
            st.rev += 1;
        }
        let f = &st.files[id];
        return json_reply(json!({ "file": st.fdto(f), "unchanged": same }), 200);
    }
    if let Some(id) = path.strip_prefix("/api/files/")
        && method == "DELETE"
        && !id.contains('/')
    {
        st.files.remove(id);
        st.rev += 1;
        return Reply {
            status: 204,
            headers: vec![],
            body: vec![],
        };
    }
    if let Some(id) = path
        .strip_prefix("/api/folders/")
        .and_then(|r| r.strip_suffix("/zip"))
        && method == "GET"
        && st.folders.contains_key(id)
    {
        return bytes_reply(st.zip_body.clone());
    }
    if let Some(id) = path
        .strip_prefix("/api/files/")
        .and_then(|r| r.strip_suffix("/copy"))
    {
        let b: Value = serde_json::from_slice(body).unwrap();
        let Some(src) = st.files.get(id) else {
            return err(404, "not_found", "File not found");
        };
        let (name, bytes) = (
            b["name"].as_str().unwrap_or(&src.name).to_string(),
            src.bytes.clone(),
        );
        let new_id = st.add_file(b["folder_id"].as_str().unwrap(), &name, "");
        st.files.get_mut(&new_id).unwrap().bytes = bytes;
        return json_reply(st.fdto(&st.files[&new_id]), 201);
    }
    if let Some(id) = path.strip_prefix("/api/files/")
        && method == "PATCH"
    {
        let b: Value = serde_json::from_slice(body).unwrap();
        let Some(f) = st.files.get_mut(id) else {
            return err(404, "not_found", "File not found");
        };
        f.name = b["name"].as_str().unwrap().to_string();
        f.folder_id = b["folder_id"].as_str().unwrap().to_string();
        st.rev += 1;
        return json_reply(st.fdto(&st.files[id]), 200);
    }
    if path == "/api/shares" && method == "GET" {
        let shares: Vec<Value> = st
            .shares
            .iter()
            .filter(|s| q.get("target").is_none_or(|t| s["target_id"] == json!(t)))
            .cloned()
            .collect();
        return json_reply(json!({ "shares": shares }), 200);
    }
    if let Some(id) = path.strip_prefix("/api/shares/")
        && method == "PATCH"
    {
        let b: Value = serde_json::from_slice(body).unwrap();
        let Some(s) = st.shares.iter_mut().find(|s| s["id"] == json!(id)) else {
            return err(404, "not_found", "Share not found");
        };
        s["expires_at"] = b["expires_at"].clone();
        return json_reply(s.clone(), 200);
    }
    if let Some(id) = path.strip_prefix("/api/shares/")
        && method == "DELETE"
    {
        st.shares.retain(|s| s["id"] != json!(id));
        return Reply {
            status: 204,
            headers: vec![],
            body: vec![],
        };
    }
    if path == "/api/shares" && method == "POST" {
        let b: Value = serde_json::from_slice(body).unwrap();
        let existing = st
            .shares
            .iter()
            .find(|s| s["target_id"] == b["target_id"] && s["permission"] == b["permission"])
            .cloned();
        let link = format!("{}/s/{}", st.base, st.share_token);
        if let (Some(mut existing), true) = (existing, b["reuse"] == json!(true)) {
            let url = if st.hide_url_on_reuse {
                Value::Null
            } else {
                json!(link)
            };
            existing["url"] = url.clone();
            let token = if url.is_null() {
                Value::Null
            } else {
                json!(st.share_token)
            };
            return json_reply(
                json!({ "share": existing, "token": token, "reused": true }),
                200,
            );
        }
        let share = json!({
            "id": format!("s_{:026}", st.shares.len() + 1), "target_type": "file", "target_id": b["target_id"],
            "permission": b["permission"], "label": b.get("label").cloned().unwrap_or(Value::Null),
            "expires_at": b.get("expires_at").cloned().unwrap_or(Value::Null),
            "token_prefix": "fols_SECR", "revoked_at": null, "created_at": TS, "url": link,
        });
        st.shares.push(share.clone());
        return json_reply(
            json!({ "share": share, "token": st.share_token, "reused": false }),
            201,
        );
    }
    err(404, "not_found", &format!("No route {method} {path}"))
}

fn public(
    st: &mut State,
    method: &str,
    path: &str,
    q: &HashMap<String, String>,
    body: &[u8],
) -> Reply {
    let parts: Vec<&str> = path.split('/').collect(); // "", api, public, token, ...
    if parts.get(3) != Some(&st.share_token.as_str()) {
        return err(404, "not_found", "Not found");
    }
    let tail = format!("/{}", parts[4..].join("/"));
    let root = st.share_root_id.clone();
    if tail == "/" && method == "GET" {
        let sub: Vec<Value> = st
            .folders
            .values()
            .filter(|d| d.id != root && st.in_subtree(&d.id, &root))
            .map(|d| st.dto(d))
            .collect();
        let files: Vec<Value> = st
            .files
            .values()
            .filter(|f| st.in_subtree(&f.folder_id, &root))
            .map(|f| st.fdto(f))
            .collect();
        let r = &st.folders[&root];
        let mut target = st.dto(&D {
            id: r.id.clone(),
            parent_id: None,
            name: r.name.clone(),
            builtin: None,
        });
        target["type"] = json!("folder");
        return json_reply(
            json!({
                "share": { "permission": st.share_permission, "target_type": "folder", "expires_at": null, "label": null },
                "target": target,
                "tree": { "folders": sub, "files": files },
            }),
            200,
        );
    }
    let content = |t: &str| {
        t.strip_prefix("/files/")
            .and_then(|r| r.strip_suffix("/content"))
            .map(str::to_string)
    };
    if let (Some(id), "GET") = (content(&tail), method) {
        return bytes_reply(
            st.files
                .get(&id)
                .map(|f| f.bytes.clone())
                .unwrap_or_default(),
        );
    }
    if st.share_permission != "edit" {
        return err(403, "forbidden", "This link is view-only");
    }
    if tail == "/files" && method == "POST" {
        let id = st.add_file(&q["folder_id"], &q["name"], "");
        st.files.get_mut(&id).unwrap().bytes = body.to_vec();
        return json_reply(st.fdto(&st.files[&id]), 201);
    }
    if let (Some(id), "PUT") = (content(&tail), method) {
        let Some(f) = st.files.get_mut(&id) else {
            return err(404, "not_found", "Not found");
        };
        f.bytes = body.to_vec();
        return json_reply(
            json!({ "file": st.fdto(&st.files[&id]), "unchanged": false }),
            200,
        );
    }
    err(404, "not_found", "Not found")
}

pub struct FakeFolio {
    pub base: String,
    pub token: String,
    pub share_token: String,
    server: Arc<Server>,
    state: Arc<Mutex<State>>,
}

impl FakeFolio {
    pub fn new() -> FakeFolio {
        let server = Arc::new(Server::http("127.0.0.1:0").unwrap());
        let base = format!(
            "http://127.0.0.1:{}",
            server.server_addr().to_ip().unwrap().port()
        );
        let token = "folt_ABCDEFGHIJKLMNOPQRSTUV".to_string();
        let share_token = "fols_SECRETSECRETSECRETSECRETSECRET1234".to_string();
        let root_id = format!("d_{:026}", 9000);
        let mut folders = BTreeMap::new();
        folders.insert(
            root_id.clone(),
            D {
                id: root_id.clone(),
                parent_id: None,
                name: String::new(),
                builtin: None,
            },
        );
        let state = Arc::new(Mutex::new(State {
            root_id: root_id.clone(),
            folders,
            files: BTreeMap::new(),
            shares: vec![],
            rev: 1,
            calls: vec![],
            scope: "write".into(),
            share_token: share_token.clone(),
            share_permission: "edit".into(),
            share_root_id: root_id,
            hide_url_on_reuse: false,
            zip_body: vec![],
            counter: 0,
            base: base.clone(),
            token: token.clone(),
        }));
        let (srv, st) = (server.clone(), state.clone());
        std::thread::spawn(move || {
            for mut rq in srv.incoming_requests() {
                let method = rq.method().as_str().to_string();
                let path = rq.url().to_string();
                let headers: HashMap<String, String> = rq
                    .headers()
                    .iter()
                    .map(|h| {
                        (
                            h.field.as_str().as_str().to_lowercase(),
                            h.value.as_str().to_string(),
                        )
                    })
                    .collect();
                let mut body = Vec::new();
                let _ = rq.as_reader().read_to_end(&mut body);
                let reply = handle(&mut st.lock().unwrap(), &method, &path, &headers, &body);
                let mut res = Response::new(
                    tiny_http::StatusCode(reply.status),
                    vec![],
                    Cursor::new(reply.body.clone()),
                    Some(reply.body.len()),
                    None,
                );
                for (k, v) in reply.headers {
                    res.add_header(Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap());
                }
                let _ = rq.respond(res);
            }
        });
        FakeFolio {
            base,
            token,
            share_token,
            server,
            state,
        }
    }

    pub fn with<T>(&self, f: impl FnOnce(&mut State) -> T) -> T {
        f(&mut self.state.lock().unwrap())
    }
    pub fn root_id(&self) -> String {
        self.with(|s| s.root_id.clone())
    }
    pub fn add_folder(&self, parent: &str, name: &str) -> String {
        self.with(|s| s.add_folder(parent, name))
    }
    pub fn add_file(&self, folder: &str, name: &str, text: &str) -> String {
        self.with(|s| s.add_file(folder, name, text))
    }
    pub fn calls(&self) -> Vec<Call> {
        self.with(|s| s.calls.clone())
    }
    pub fn file_names(&self) -> Vec<String> {
        self.with(|s| s.files.values().map(|f| f.name.clone()).collect())
    }
    pub fn file_text(&self, name: &str) -> Option<String> {
        self.with(|s| {
            s.files
                .values()
                .find(|f| f.name == name)
                .map(|f| String::from_utf8_lossy(&f.bytes).to_string())
        })
    }
    pub fn folder_id(&self, name: &str) -> Option<String> {
        self.with(|s| {
            s.folders
                .values()
                .find(|d| d.name == name)
                .map(|d| d.id.clone())
        })
    }
    pub fn link(&self) -> String {
        format!("{}/s/{}", self.base, self.share_token)
    }
}

impl Drop for FakeFolio {
    fn drop(&mut self) {
        self.server.unblock();
    }
}

#[derive(Clone, Default)]
pub struct Buf(pub Arc<Mutex<Vec<u8>>>);
impl Write for Buf {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(b);
        Ok(b.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}
impl Buf {
    pub fn text(&self) -> String {
        String::from_utf8_lossy(&self.0.lock().unwrap()).to_string()
    }
    pub fn clear(&self) {
        self.0.lock().unwrap().clear();
    }
}

pub struct Harness {
    pub ctx: Ctx,
    pub out: Buf,
    pub errs: Buf,
    pub dir: PathBuf,
    _tmp: tempfile::TempDir,
}

impl Harness {
    pub fn run(&mut self, args: &[&str]) -> i32 {
        let argv: Vec<String> = args.iter().map(|s| s.to_string()).collect();
        folio::run(&argv, &mut self.ctx)
    }
    pub fn json(&self) -> Value {
        serde_json::from_str(&self.out.text())
            .unwrap_or_else(|e| panic!("not JSON ({e}): {}", self.out.text()))
    }
    pub fn write(&self, rel: &str, content: &str) {
        let p = self.dir.join(rel);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, content).unwrap();
    }
    pub fn read(&self, rel: &str) -> String {
        std::fs::read_to_string(self.dir.join(rel)).unwrap()
    }
    pub fn set_env(&mut self, k: &str, v: &str) {
        self.ctx.env.insert(k.into(), v.into());
    }
}

pub fn harness(fake: Option<&FakeFolio>, env: &[(&str, &str)], stdin: &str) -> Harness {
    let tmp = tempfile::tempdir().unwrap();
    let dir = tmp.path().to_path_buf();
    let (out, errs) = (Buf::default(), Buf::default());
    let mut vars: HashMap<String, String> = HashMap::new();
    vars.insert(
        "XDG_CONFIG_HOME".into(),
        dir.join("config").display().to_string(),
    );
    vars.insert(
        "XDG_CACHE_HOME".into(),
        dir.join("cache").display().to_string(),
    );
    if let Some(f) = fake {
        vars.insert("FOLIO_URL".into(), f.base.clone());
        vars.insert("FOLIO_TOKEN".into(), f.token.clone());
    }
    for (k, v) in env {
        vars.insert(k.to_string(), v.to_string());
    }
    let ctx = Ctx {
        env: vars,
        cwd: dir.clone(),
        stdout: Box::new(out.clone()),
        stderr: Box::new(errs.clone()),
        stdin: Box::new(Cursor::new(stdin.as_bytes().to_vec())),
        stdin_is_tty: false,
        platform: "linux".into(),
        arch: "x64".into(),
        exe: PathBuf::from("folio"),
        json: false,
        secrets: vec![],
    };
    Harness {
        ctx,
        out,
        errs,
        dir,
        _tmp: tmp,
    }
}
