//! Everything a command touches outside its arguments, so tests can fake it.
use crate::error::redact_tokens;
use std::collections::HashMap;
use std::io::{IsTerminal, Read, Write};
use std::path::{Path, PathBuf};

pub struct Ctx {
    pub env: HashMap<String, String>,
    pub cwd: PathBuf,
    pub stdout: Box<dyn Write + Send>,
    pub stderr: Box<dyn Write + Send>,
    pub stdin: Box<dyn Read + Send>,
    pub stdin_is_tty: bool,
    /// `linux`, `darwin` or `windows`.
    pub platform: String,
    /// `x64` or `arm64`.
    pub arch: String,
    /// The running executable (what `folio update` replaces).
    pub exe: PathBuf,
    /// Set per command from `--json`.
    pub json: bool,
    /// Share tokens to redact from every output line (guest mode).
    pub secrets: Vec<String>,
}

pub fn platform_name() -> &'static str {
    match std::env::consts::OS {
        "macos" => "darwin",
        other => other,
    }
}

pub fn arch_name() -> &'static str {
    match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        other => other,
    }
}

impl Ctx {
    pub fn real() -> Ctx {
        Ctx {
            env: std::env::vars().collect(),
            cwd: std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")),
            stdout: Box::new(std::io::stdout()),
            stderr: Box::new(std::io::stderr()),
            stdin: Box::new(std::io::stdin()),
            stdin_is_tty: std::io::stdin().is_terminal(),
            platform: platform_name().into(),
            arch: arch_name().into(),
            exe: std::env::current_exe().unwrap_or_else(|_| PathBuf::from("folio")),
            json: false,
            secrets: Vec::new(),
        }
    }

    pub fn env(&self, key: &str) -> Option<&str> {
        self.env.get(key).map(String::as_str)
    }

    /// Like JS `env.X || undefined`: unset and empty are the same.
    pub fn env_nonempty(&self, key: &str) -> Option<&str> {
        self.env(key).filter(|v| !v.is_empty())
    }

    fn redacted(&self, s: &str) -> String {
        if self.secrets.is_empty() {
            s.to_string()
        } else {
            redact_tokens(s, &self.secrets)
        }
    }

    pub fn out(&mut self, s: &str) {
        let s = self.redacted(s);
        let _ = self.stdout.write_all(s.as_bytes());
        let _ = self.stdout.flush();
    }

    pub fn err(&mut self, s: &str) {
        let s = self.redacted(s);
        let _ = self.stderr.write_all(s.as_bytes());
        let _ = self.stderr.flush();
    }

    /// Raw bytes to stdout (`cat`); never redacted.
    pub fn out_bytes(&mut self, b: &[u8]) {
        let _ = self.stdout.write_all(b);
        let _ = self.stdout.flush();
    }

    pub fn read_stdin(&mut self) -> std::io::Result<Vec<u8>> {
        let mut v = Vec::new();
        self.stdin.read_to_end(&mut v)?;
        Ok(v)
    }

    /// Ask on stderr, read one line from stdin.
    pub fn prompt(&mut self, question: &str) -> String {
        let _ = self.stderr.write_all(question.as_bytes());
        let _ = self.stderr.flush();
        let mut line = Vec::new();
        let mut b = [0u8; 1];
        while let Ok(1) = self.stdin.read(&mut b) {
            if b[0] == b'\n' {
                break;
            }
            line.push(b[0]);
        }
        String::from_utf8_lossy(&line)
            .trim_end_matches('\r')
            .to_string()
    }

    pub fn resolve(&self, p: impl AsRef<Path>) -> PathBuf {
        crate::util::resolve(&self.cwd, p)
    }

    pub fn home(&self) -> PathBuf {
        if let Some(h) = self.env_nonempty("HOME") {
            return PathBuf::from(h);
        }
        if self.platform == "windows"
            && let Some(h) = self.env_nonempty("USERPROFILE")
        {
            return PathBuf::from(h);
        }
        PathBuf::from("/")
    }

    pub fn config_dir(&self) -> PathBuf {
        if let Some(x) = self.env_nonempty("XDG_CONFIG_HOME") {
            return Path::new(x).join("folio");
        }
        if self.platform == "windows"
            && let Some(a) = self.env_nonempty("APPDATA")
        {
            return Path::new(a).join("folio");
        }
        self.home().join(".config").join("folio")
    }

    pub fn cache_dir(&self) -> PathBuf {
        if let Some(x) = self.env_nonempty("XDG_CACHE_HOME") {
            return Path::new(x).join("folio");
        }
        if self.platform == "windows"
            && let Some(a) = self.env_nonempty("LOCALAPPDATA")
        {
            return Path::new(a).join("folio");
        }
        self.home().join(".cache").join("folio")
    }
}
