//! A thin HTTP wrapper: base URL, bearer auth, CSRF header, and error mapping to `CliError`.
use crate::contract;
use crate::error::{CliError, EXIT_SERVER, Result, exit_for_error, redact_tokens};
use crate::util::form_encode;
use crate::wire::ErrorEnvelope;
use serde::de::DeserializeOwned;
use serde_json::Value;

#[derive(Default)]
pub struct Req {
    pub query: Vec<(&'static str, String)>,
    pub json: Option<Value>,
    pub body: Option<Vec<u8>>,
    pub headers: Vec<(&'static str, String)>,
    /// Statuses that are returned instead of raised (e.g. 304).
    pub allow: Vec<u16>,
}

impl Req {
    pub fn new() -> Req {
        Req::default()
    }
    pub fn query(mut self, k: &'static str, v: impl Into<String>) -> Req {
        self.query.push((k, v.into()));
        self
    }
    pub fn json(mut self, v: Value) -> Req {
        self.json = Some(v);
        self
    }
    /// An `application/octet-stream` body.
    pub fn octets(mut self, b: &[u8]) -> Req {
        self.body = Some(b.to_vec());
        self.headers
            .push(("Content-Type", "application/octet-stream".into()));
        self
    }
    pub fn header(mut self, k: &'static str, v: impl Into<String>) -> Req {
        self.headers.push((k, v.into()));
        self
    }
    pub fn allow(mut self, status: u16) -> Req {
        self.allow.push(status);
        self
    }
}

pub struct Resp {
    pub status: u16,
    pub etag: Option<String>,
    body: ureq::Body,
}

impl Resp {
    pub fn bytes(mut self) -> Result<Vec<u8>> {
        self.body
            .with_config()
            .limit(u64::MAX)
            .read_to_vec()
            .map_err(|e| {
                CliError::new(
                    EXIT_SERVER,
                    "network",
                    format!("Cannot read the response: {e}"),
                )
            })
    }
    pub fn json<T: DeserializeOwned>(self) -> std::result::Result<T, String> {
        let bytes = self.bytes().map_err(|e| e.message.clone())?;
        serde_json::from_slice(&bytes).map_err(|e| e.to_string())
    }
}

pub struct ApiClient {
    pub base_url: String,
    token: Option<String>,
    secrets: Vec<String>,
    agent: ureq::Agent,
}

pub fn agent() -> ureq::Agent {
    let config = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .build();
    ureq::Agent::new_with_config(config)
}

/// Send one request with an arbitrary agent: used by the client and by `update` (GitHub).
pub fn send(
    agent: &ureq::Agent,
    method: &str,
    url: &str,
    headers: &[(String, String)],
    body: Option<Vec<u8>>,
) -> std::result::Result<Resp, String> {
    let mut b = ureq::http::Request::builder().method(method).uri(url);
    for (k, v) in headers {
        b = b.header(k.as_str(), v.as_str());
    }
    let res = match body {
        Some(body) => agent.run(b.body(body).map_err(|e| e.to_string())?),
        None => agent.run(b.body(()).map_err(|e| e.to_string())?),
    }
    .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let etag = res
        .headers()
        .get("etag")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    Ok(Resp {
        status,
        etag,
        body: res.into_body(),
    })
}

impl ApiClient {
    pub fn new(base_url: &str, token: Option<&str>, secrets: &[String]) -> ApiClient {
        ApiClient {
            base_url: base_url.to_string(),
            token: token.map(str::to_string),
            secrets: secrets.to_vec(),
            agent: agent(),
        }
    }

    pub fn request(&self, method: &str, path: &str, req: Req) -> Result<Resp> {
        let mut url = format!("{}{}", self.base_url, path);
        for (i, (k, v)) in req.query.iter().enumerate() {
            url.push(if i == 0 { '?' } else { '&' });
            url.push_str(&format!("{}={}", form_encode(k), form_encode(v)));
        }
        let mut headers: Vec<(String, String)> =
            vec![(contract::get().csrf_header.clone(), "cli".into())];
        for (k, v) in &req.headers {
            headers.push((k.to_string(), v.clone()));
        }
        if let Some(t) = &self.token {
            headers.push(("Authorization".into(), format!("Bearer {t}")));
        }
        let body = if let Some(j) = &req.json {
            headers.push(("Content-Type".into(), "application/json".into()));
            Some(j.to_string().into_bytes())
        } else {
            req.body
        };
        let res = send(&self.agent, method, &url, &headers, body).map_err(|msg| {
            CliError::new(
                EXIT_SERVER,
                "network",
                redact_tokens(
                    &format!("Cannot reach {}: {msg}", self.base_url),
                    &self.secrets,
                ),
            )
        })?;
        if (200..300).contains(&res.status) || req.allow.contains(&res.status) {
            return Ok(res);
        }
        Err(self.error_from(res))
    }

    fn error_from(&self, res: Resp) -> CliError {
        let status = res.status;
        let text = res.bytes().unwrap_or_default();
        let known = &contract::get().error_status;
        if let Ok(env) = serde_json::from_slice::<ErrorEnvelope>(&text) {
            let e = env.error;
            if known.contains_key(&e.code) {
                let mut err = CliError::new(
                    exit_for_error(Some(&e.code), status),
                    e.code,
                    redact_tokens(&e.message, &self.secrets),
                );
                err.details = e.details;
                return err;
            }
        }
        let mut message = format!("HTTP {status}");
        if status == 404 || status == 401 {
            message.push_str(
                " (no Folio error body: the server may be older than this CLI, or the URL is wrong)",
            );
        }
        CliError::new(
            exit_for_error(None, status),
            format!("http_{status}"),
            message,
        )
    }

    pub fn json<T: DeserializeOwned>(&self, method: &str, path: &str, req: Req) -> Result<T> {
        let res = self.request(method, path, req)?;
        res.json::<T>().map_err(|msg| {
            let p = path.split('?').next().unwrap_or("");
            CliError::new(
                EXIT_SERVER,
                "bad_response",
                format!(
                    "Unexpected response from {method} {}: {msg} (server may be older than this CLI)",
                    mask_share_token(p)
                ),
            )
        })
    }

    pub fn bytes(&self, method: &str, path: &str, req: Req) -> Result<Vec<u8>> {
        self.request(method, path, req)?.bytes()
    }

    pub fn none(&self, method: &str, path: &str, req: Req) -> Result<()> {
        self.request(method, path, req).map(|_| ())
    }
}

/// `/api/public/fols_abc…/x` → `/api/public/fols_…/x`.
fn mask_share_token(path: &str) -> String {
    let prefix = &contract::get().share_token_prefix;
    match path.find(prefix.as_str()) {
        Some(i) => {
            let end = path[i..].find('/').map_or(path.len(), |e| i + e);
            format!("{}{prefix}…{}", &path[..i], &path[end..])
        }
        None => path.to_string(),
    }
}
