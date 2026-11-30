mod common;
use common::{FakeFolio, harness};
use std::fs;

/// A stored zip with `top.md` and `a/b.md`.
fn zip_fixture() -> Vec<u8> {
    let mut out = Vec::new();
    let mut central = Vec::new();
    let entries: [(&str, &[u8]); 2] = [("top.md", b"T"), ("a/b.md", b"B")];
    for (name, data) in entries {
        let offset = out.len() as u32;
        out.extend(0x04034b50u32.to_le_bytes());
        out.extend([20, 0, 0, 0, 0, 0]);
        out.extend([0u8; 8]);
        out.extend((data.len() as u32).to_le_bytes());
        out.extend((data.len() as u32).to_le_bytes());
        out.extend((name.len() as u16).to_le_bytes());
        out.extend([0, 0]);
        out.extend(name.as_bytes());
        out.extend(data);
        central.extend(0x02014b50u32.to_le_bytes());
        central.extend([20, 0, 20, 0, 0, 0, 0, 0]);
        central.extend([0u8; 8]);
        central.extend((data.len() as u32).to_le_bytes());
        central.extend((data.len() as u32).to_le_bytes());
        central.extend((name.len() as u16).to_le_bytes());
        central.extend([0u8; 12]);
        central.extend(offset.to_le_bytes());
        central.extend(name.as_bytes());
    }
    let cd = out.len() as u32;
    out.extend(&central);
    out.extend(0x06054b50u32.to_le_bytes());
    out.extend([0u8; 4]);
    out.extend(2u16.to_le_bytes());
    out.extend(2u16.to_le_bytes());
    out.extend((central.len() as u32).to_le_bytes());
    out.extend(cd.to_le_bytes());
    out.extend([0, 0]);
    out
}

#[test]
fn sends_bearer_and_csrf_and_maps_errors_to_exit_codes() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[("FOLIO_TOKEN", "folt_wrongwrongwrong")], "");
    assert_eq!(h.run(&["ls"]), 3);
    assert!(h.errs.text().contains("unauthorized"));
    let mut h2 = harness(Some(&f), &[], "");
    assert_eq!(h2.run(&["cat", "/nope.md"]), 2);
    assert!(f.calls().iter().all(|c| {
        c.headers
            .get("authorization")
            .is_some_and(|a| a.starts_with("Bearer "))
    }));
    assert!(
        f.calls()
            .iter()
            .all(|c| c.headers.get("x-folio-client").is_some_and(|v| v == "cli"))
    );
}

#[test]
fn reports_a_missing_login_with_exit_3() {
    let mut h = harness(None, &[], "");
    assert_eq!(h.run(&["ls"]), 3);
}

#[test]
fn login_verifies_via_me_and_stores_config_0600_whoami_shows_scope() {
    let f = FakeFolio::new();
    f.with(|s| s.scope = "read".into());
    let mut h = harness(Some(&f), &[("FOLIO_URL", ""), ("FOLIO_TOKEN", "")], "");
    assert_eq!(h.run(&["login", "--url", &f.base, "--token", &f.token]), 0);
    let path = h.dir.join("config/folio/config.json");
    let stored: serde_json::Value =
        serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
    assert_eq!(
        stored,
        serde_json::json!({ "url": f.base, "token": f.token })
    );
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(
            fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o600
        );
    }
    let mut h2 = harness(Some(&f), &[("FOLIO_URL", ""), ("FOLIO_TOKEN", "")], "");
    h2.set_env(
        "XDG_CONFIG_HOME",
        &h.dir.join("config").display().to_string(),
    );
    assert_eq!(h2.run(&["whoami"]), 0);
    assert!(h2.out.text().contains("(read)"));
    assert_eq!(h2.run(&["logout"]), 0);
    assert!(!path.exists());
}

#[test]
fn login_reads_the_token_from_stdin() {
    let f = FakeFolio::new();
    let mut h = harness(
        Some(&f),
        &[("FOLIO_URL", ""), ("FOLIO_TOKEN", "")],
        &format!("{}\n", f.token),
    );
    assert_eq!(h.run(&["login", "--url", &f.base]), 0);
    assert!(h.dir.join("config/folio/config.json").exists());
    let mut bad = harness(
        Some(&f),
        &[("FOLIO_URL", ""), ("FOLIO_TOKEN", "")],
        "nope\n",
    );
    assert_eq!(bad.run(&["login", "--url", &f.base]), 1);
}

#[test]
fn read_tokens_are_refused_on_writes() {
    let f = FakeFolio::new();
    f.with(|s| s.scope = "read".into());
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "hi");
    assert_eq!(h.run(&["push", "a.md"]), 3);
}

#[test]
fn push_creates_skips_unchanged_replaces_validates_and_shares_with_reuse() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "hello");
    assert_eq!(h.run(&["push", "a.md", "/docs/", "--mkdir", "--json"]), 0);
    let first = &h.json()["files"][0];
    assert_eq!(first["path"], "/docs/a.md");
    assert_eq!(first["action"], "created");
    assert_eq!(f.file_names(), vec!["a.md"]);

    h.out.clear();
    assert_eq!(h.run(&["push", "a.md", "/docs/", "--json"]), 0);
    assert_eq!(h.json()["files"][0]["action"], "unchanged");
    assert_eq!(f.calls().iter().filter(|c| c.method == "PUT").count(), 0);

    h.write("a.md", "changed");
    h.out.clear();
    assert_eq!(h.run(&["push", "a.md", "/docs/a.md", "--json"]), 0);
    assert_eq!(h.json()["files"][0]["action"], "updated");

    // missing parent without --mkdir
    assert_eq!(
        harness(Some(&f), &[], "").run(&["push", "a.md", "/nope/x.md"]),
        2
    );
    // validation
    h.write("bad.excalidraw", r#"{"type":"nope"}"#);
    assert_eq!(h.run(&["push", "bad.excalidraw", "/"]), 4);
    assert_eq!(h.run(&["push", "bad.excalidraw", "/", "--no-validate"]), 0);
    // size limit (1000 bytes in the fake)
    h.write("big.md", &"x".repeat(2000));
    assert_eq!(h.run(&["push", "big.md", "/"]), 4);
    assert!(h.errs.text().contains("file_too_large"));

    // share: creates, then the same call prints the existing link
    h.out.clear();
    assert_eq!(h.run(&["share", "/docs/a.md"]), 0);
    let url = f.link();
    assert_eq!(h.out.text().trim(), url);
    h.out.clear();
    assert_eq!(h.run(&["share", "/docs/a.md"]), 0);
    assert_eq!(h.out.text().trim(), url);
    assert_eq!(f.with(|s| s.shares.len()), 1);
    // --new creates another
    assert_eq!(h.run(&["share", "/docs/a.md", "--new"]), 0);
    assert_eq!(f.with(|s| s.shares.len()), 2);
    // unrecoverable link on reuse
    f.with(|s| s.hide_url_on_reuse = true);
    let mut h3 = harness(Some(&f), &[], "");
    assert_eq!(h3.run(&["share", "/docs/a.md"]), 4);
    assert!(h3.errs.text().contains("--new"));
}

#[test]
fn push_share_prints_a_link_and_edit_needs_share() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "hello");
    assert_eq!(h.run(&["push", "a.md", "--share"]), 0);
    assert!(h.out.text().contains(&format!("{}/s/", f.base)));
    assert_eq!(h.run(&["push", "a.md", "--edit"]), 1);
}

#[test]
fn push_from_stdin_needs_a_destination_name() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "from stdin");
    assert_eq!(h.run(&["push", "-"]), 1);
    let mut h = harness(Some(&f), &[], "from stdin");
    assert_eq!(h.run(&["push", "-", "/note.md"]), 0);
    assert_eq!(f.file_text("note.md").as_deref(), Some("from stdin"));
}

#[test]
fn caches_the_tree_with_if_none_match() {
    let f = FakeFolio::new();
    f.add_file(&f.root_id(), "x.md", "x");
    let mut h = harness(Some(&f), &[], "");
    h.run(&["ls"]);
    h.run(&["ls"]);
    let rev = f.with(|s| s.rev);
    let trees: Vec<_> = f
        .calls()
        .into_iter()
        .filter(|c| c.path == "/api/tree")
        .collect();
    assert!(!trees[0].headers.contains_key("if-none-match"));
    assert_eq!(
        trees[1].headers.get("if-none-match").unwrap(),
        &format!("\"{rev}\"")
    );
}

#[test]
fn ls_prints_folders_first_with_sizes() {
    let f = FakeFolio::new();
    let d = f.add_folder(&f.root_id(), "docs");
    f.add_file(&d, "a.md", &"x".repeat(1280));
    f.add_file(&f.root_id(), "b.md", "bb");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["ls"]), 0);
    assert_eq!(
        h.out.text(),
        "d         -  2026-01-01T00:00  docs/\nf       2 B  2026-01-01T00:00  b.md\n"
    );
    h.out.clear();
    assert_eq!(h.run(&["ls", "-R"]), 0);
    assert!(
        h.out
            .text()
            .contains("1.3 KB  2026-01-01T00:00  /docs/a.md")
    );
}

#[test]
fn sync_pushes_by_hash_skips_unchanged_and_trashes_deletions() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("src/a.md", "a");
    h.write("src/sub/b.md", "b");
    assert_eq!(h.run(&["sync", "src", "/proj", "--json"]), 0);
    assert_eq!(h.json()["counts"], serde_json::json!({ "created": 2 }));
    h.out.clear();
    assert_eq!(h.run(&["sync", "src", "/proj", "--json"]), 0);
    assert_eq!(h.json()["counts"], serde_json::json!({ "unchanged": 2 }));
    h.write("src/a.md", "a2");
    h.out.clear();
    h.run(&["sync", "src", "/proj", "--json"]);
    assert_eq!(
        h.json()["counts"],
        serde_json::json!({ "updated": 1, "unchanged": 1 })
    );
    // no --delete: nothing trashed; with --delete the extra remote file goes
    f.add_file(&f.folder_id("proj").unwrap(), "extra.md", "e");
    h.run(&["sync", "src", "/proj"]);
    assert!(!f.calls().iter().any(|c| c.method == "DELETE"));
    h.out.clear();
    h.run(&["sync", "src", "/proj", "--delete", "--dry-run", "--json"]);
    assert_eq!(h.json()["counts"]["deleted"], 1);
    assert!(!f.calls().iter().any(|c| c.method == "DELETE"));
    h.run(&["sync", "src", "/proj", "--delete"]);
    assert_eq!(f.calls().iter().filter(|c| c.method == "DELETE").count(), 1);
}

#[test]
fn pull_writes_a_file_and_cat_writes_bytes() {
    let f = FakeFolio::new();
    f.add_file(&f.root_id(), "x.md", "content");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["pull", "/x.md", "out.md"]), 0);
    assert_eq!(h.read("out.md"), "content");
    h.out.clear();
    assert_eq!(h.run(&["cat", "/x.md"]), 0);
    assert_eq!(h.out.text(), "content");
}

#[test]
fn rm_needs_r_for_folders_and_trashes_files() {
    let f = FakeFolio::new();
    f.add_file(&f.root_id(), "x.md", "x");
    f.add_folder(&f.root_id(), "d");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["rm", "/d"]), 1);
    assert_eq!(h.run(&["rm", "/x.md", "--json"]), 0);
    assert_eq!(h.json()["trashed"][0]["path"], "/x.md");
    assert!(f.file_names().is_empty());
}

#[test]
fn usage_errors_exit_1_and_json_errors_go_to_stderr() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["ls", "--nope"]), 1);
    assert_eq!(h.errs.text(), "folio: usage: Unknown option '--nope'\n");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["--json", "cat", "/missing"]), 2);
    let e: serde_json::Value = serde_json::from_str(&h.errs.text()).unwrap();
    assert_eq!(e["error"]["code"], "not_found");
    assert_eq!(h.run(&["bogus"]), 1);
    assert_eq!(h.run(&[]), 1);
    assert_eq!(h.run(&["--help"]), 0);
    assert_eq!(h.run(&["ls", "--help"]), 0);
    assert!(h.out.text().contains("folio ls [path] [-R]"));
}

#[test]
fn open_prints_the_app_url() {
    let f = FakeFolio::new();
    let d = f.add_folder(&f.root_id(), "my docs");
    f.add_file(&d, "a b.md", "x");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["open", "/my docs/a b.md"]), 0);
    assert_eq!(
        h.out.text().trim(),
        format!("{}/files/my%20docs/a%20b.md", f.base)
    );
}

mod guest {
    use super::*;
    use common::Harness;

    fn setup(permission: &str) -> (FakeFolio, Harness, String) {
        let f = FakeFolio::new();
        f.with(|s| s.share_permission = permission.into());
        let shared = f.add_folder(&f.root_id(), "shared");
        f.add_file(&f.root_id(), "private.md", "secret");
        f.add_file(&shared, "a.md", "A");
        f.with(|s| s.share_root_id = shared.clone());
        let link = f.link();
        // Guests have no account: no FOLIO_TOKEN, and no config.
        let h = harness(Some(&f), &[("FOLIO_URL", ""), ("FOLIO_TOKEN", "")], "");
        (f, h, link)
    }

    #[test]
    fn lists_and_reads_relative_to_the_shared_item_using_only_api_public() {
        let (f, mut h, link) = setup("view");
        assert_eq!(h.run(&["ls", "--share", &link, "--json"]), 0);
        let paths: Vec<String> = h.json()["items"]
            .as_array()
            .unwrap()
            .iter()
            .map(|i| i["path"].as_str().unwrap().to_string())
            .collect();
        assert_eq!(paths, vec!["/a.md"]);
        h.out.clear();
        assert_eq!(h.run(&["cat", "/a.md", "--share", &link]), 0);
        assert_eq!(h.out.text(), "A");
        assert!(f.calls().iter().all(|c| c.path.starts_with("/api/public/")));
        assert!(
            f.calls()
                .iter()
                .all(|c| !c.headers.contains_key("authorization"))
        );
        assert_eq!(h.run(&["cat", "/private.md", "--share", &link]), 2);
    }

    #[test]
    fn share_may_come_before_the_command() {
        let (_f, mut h, link) = setup("view");
        assert_eq!(h.run(&["--share", &link, "--json", "ls"]), 0);
        assert_eq!(h.json()["items"][0]["path"], "/a.md");
    }

    #[test]
    fn refuses_writes_on_view_links_allows_them_on_edit_links() {
        let (f, mut h, link) = setup("view");
        h.write("n.md", "new");
        assert_eq!(h.run(&["push", "n.md", "--share", &link]), 3);
        assert!(h.errs.text().contains("view-only"));
        assert!(!f.calls().iter().any(|c| c.method != "GET"));

        let (f, mut h, link) = setup("edit");
        h.write("n.md", "new");
        assert_eq!(h.run(&["push", "n.md", "--share", &link]), 0);
        assert!(f.file_names().contains(&"n.md".to_string()));
    }

    #[test]
    fn never_prints_the_full_share_token() {
        let (f, mut h, link) = setup("view");
        h.run(&["ls", "--share", &link]);
        h.run(&["ls", "--share", &link, "--json"]);
        h.run(&["cat", "/missing.md", "--share", &link]);
        h.run(&[
            "ls",
            "--share",
            &format!("{}/s/fols_WRONGWRONGWRONGWRONG", f.base),
        ]);
        h.write("n.md", "new");
        h.run(&["push", "n.md", "--share", &link]);
        let all = h.out.text() + &h.errs.text();
        assert!(!all.contains(&f.share_token));
        assert!(!all.contains("SECRETSECRET"));
        assert!(!all.contains("WRONGWRONG"));
    }

    #[test]
    fn never_writes_the_share_token_to_the_config() {
        let (_f, mut h, link) = setup("view");
        h.run(&["ls", "--share", &link]);
        assert!(!h.dir.join("config/folio/config.json").exists());
    }

    #[test]
    fn pulls_a_folder_file_by_file() {
        let (_f, mut h, link) = setup("view");
        assert_eq!(h.run(&["pull", "/", "out", "--share", &link]), 0);
        assert_eq!(h.read("out/a.md"), "A");
    }

    #[test]
    fn folio_share_works_like_share() {
        let (f, mut h, link) = setup("view");
        h.set_env("FOLIO_SHARE", &link);
        assert_eq!(h.run(&["ls"]), 0);
        assert!(f.calls().iter().all(|c| c.path.starts_with("/api/public/")));
        assert_eq!(h.run(&["sync", "x", "/y"]), 1);
    }
}

// ---- more commands ----

#[test]
fn mkdir_mv_cp_shares_and_unshare() {
    let f = FakeFolio::new();
    let id = f.add_file(&f.root_id(), "a.md", "A");
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["mkdir", "-p", "/x/y", "--json"]), 0);
    assert_eq!(h.json()["created"][0]["path"], "/x/y");
    assert_eq!(h.run(&["mkdir", "/x"]), 4); // exists
    assert_eq!(h.run(&["mkdir", "/nope/z"]), 2);

    h.out.clear();
    assert_eq!(h.run(&["mv", "/a.md", "/x/y/"]), 0);
    assert_eq!(h.out.text(), "/a.md -> /x/y/a.md\n");
    assert_eq!(h.run(&["mv", "/x/y/a.md", "/x/b.md"]), 0);
    assert_eq!(h.run(&["mv", &id, "/missing/"]), 2);

    h.out.clear();
    assert_eq!(h.run(&["cp", "/x/b.md", "/c.md"]), 0);
    assert_eq!(h.out.text(), "/x/b.md -> /c.md\n");
    assert_eq!(f.file_text("c.md").as_deref(), Some("A"));
    assert_eq!(h.run(&["cp", "/x/b.md", "/c.md"]), 4);

    h.out.clear();
    assert_eq!(h.run(&["share", "/c.md", "--edit", "--json"]), 0);
    let shared = h.json();
    assert_eq!(shared["share"]["permission"], "edit");
    assert_eq!(shared["reused"], false);
    h.out.clear();
    assert_eq!(h.run(&["shares"]), 0);
    assert!(h.out.text().contains("edit  /c.md  no expiry  "));
    assert!(h.out.text().starts_with("s_"));
    let share_id = f.with(|s| s.shares[0]["id"].as_str().unwrap().to_string());
    assert_eq!(h.run(&["unshare", "nope"]), 1);
    h.out.clear();
    assert_eq!(h.run(&["unshare", &share_id]), 0);
    assert_eq!(h.out.text(), format!("revoked {share_id}\n"));
    h.out.clear();
    assert_eq!(h.run(&["shares"]), 0);
    assert_eq!(h.out.text(), "No shares.\n");
}

#[test]
fn pull_extracts_a_folder_zip_or_keeps_it_with_zip() {
    let f = FakeFolio::new();
    let d = f.add_folder(&f.root_id(), "docs");
    f.with(|s| s.zip_body = zip_fixture());
    let mut h = harness(Some(&f), &[], "");
    assert_eq!(h.run(&["pull", "/docs", "--json"]), 0);
    assert_eq!(h.read("docs/a/b.md"), "B");
    assert_eq!(h.json()["pulled"].as_array().unwrap().len(), 2);
    assert_eq!(h.run(&["pull", &d, "here"]), 0);
    assert_eq!(h.read("here/top.md"), "T");
    assert_eq!(h.run(&["pull", "/docs", "--zip"]), 0);
    assert!(h.dir.join("docs.zip").exists());
}

#[test]
fn skills_commands() {
    let mut h = harness(None, &[], "");
    assert_eq!(h.run(&["skills", "list", "--json"]), 0);
    assert_eq!(h.json()["skills"][0]["name"], "folio");
    h.out.clear();
    assert_eq!(
        h.run(&["skills", "get", "folio", "--ref", "excalidraw", "--json"]),
        0
    );
    assert_eq!(h.json()["files"][0]["path"], "references/excalidraw.md");
    h.out.clear();
    assert_eq!(h.run(&["skills", "get", "nope"]), 2);
    assert_eq!(h.run(&["skills"]), 1);
    assert_eq!(h.run(&["skills", "path"]), 0);
    let root = h.out.text().trim().to_string();
    assert!(std::path::Path::new(&root).join("folio/SKILL.md").exists());
    assert!(root.contains(&format!("skills/{}", folio::version::VERSION)));
    h.out.clear();
    assert_eq!(h.run(&["skills", "install", "--dir", "stub"]), 0);
    assert!(h.read("stub/SKILL.md").contains("folio skills get folio"));
    assert_eq!(h.run(&["skills", "install", "--dir", "stub"]), 4);
    assert_eq!(h.run(&["skills", "install", "--dir", "stub", "--force"]), 0);
}

#[test]
fn version_and_help() {
    let mut h = harness(None, &[], "");
    assert_eq!(h.run(&["--version"]), 0);
    assert!(
        h.out
            .text()
            .starts_with(&format!("folio {} (", folio::version::VERSION))
    );
    h.out.clear();
    assert_eq!(h.run(&["help"]), 0);
    let help = h.out.text();
    assert!(help.contains("Usage: folio <command> [options]   (add --json for machine output)"));
    assert!(help.contains("  folio push <local…|-> [dest[/]]"));
    assert!(help.contains(
        "Exit codes: 0 ok, 1 usage, 2 not found, 3 auth, 4 conflict/validation, 5 server/network."
    ));
}
