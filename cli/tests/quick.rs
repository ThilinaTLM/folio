mod common;
use common::{FakeFolio, harness};

fn qs(f: &FakeFolio) -> String {
    f.folder_id("Quick Shares").expect("Quick Shares folder")
}

#[test]
fn a_local_file_is_quick_shared_then_replaced_with_the_same_link() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("notes.md", "one");
    assert_eq!(h.run(&["share", "notes.md"]), 0);
    let out = h.out.text();
    let lines: Vec<&str> = out.lines().collect();
    assert_eq!(lines[0], f.link());
    assert!(lines[1].starts_with("created \u{b7} expires "), "{out}");
    assert!(lines[1].ends_with("(in 30 days)"), "{out}");
    assert_eq!(f.file_text("notes.md").as_deref(), Some("one"));
    assert_eq!(f.with(|s| s.shares.len()), 1);
    let first_expiry = f.with(|s| s.shares[0]["expires_at"].clone());
    assert!(first_expiry.is_string());

    // Same content again: nothing uploaded, same link.
    h.out.clear();
    assert_eq!(h.run(&["share", "notes.md"]), 0);
    let out = h.out.text();
    assert!(
        out.lines()
            .nth(1)
            .unwrap()
            .starts_with("unchanged \u{b7} same link"),
        "{out}"
    );

    // Edited: same name, same link, content replaced.
    h.write("notes.md", "two");
    h.out.clear();
    assert_eq!(h.run(&["share", "notes.md", "--json"]), 0);
    let v = h.json();
    assert_eq!(v["replaced"], true);
    assert_eq!(v["outcome"], "replaced");
    assert_eq!(v["reused"], true);
    assert_eq!(v["url"], f.link());
    assert_eq!(v["path"], "/Quick Shares/notes.md");
    assert!(v["expires_at"].is_string());
    assert_eq!(f.file_text("notes.md").as_deref(), Some("two"));
    assert_eq!(f.file_names(), vec!["notes.md"]);
    assert_eq!(f.with(|s| s.shares.len()), 1);
    // The reuse refreshed the expiry with a PATCH (once per re-share).
    assert_eq!(
        f.calls()
            .iter()
            .filter(|c| c.method == "PATCH" && c.path.starts_with("/api/shares/"))
            .count(),
        2
    );
    // The file is in the Quick Shares folder.
    let _ = qs(&f);
    h.write("notes.md", "three");
    h.out.clear();
    assert_eq!(h.run(&["share", "notes.md"]), 0);
    assert!(
        h.out
            .text()
            .contains("replaced \u{b7} same link \u{b7} expires")
    );
}

#[test]
fn new_uploads_under_a_unique_name_with_a_new_link() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("notes.md", "one");
    assert_eq!(h.run(&["share", "notes.md"]), 0);
    h.write("notes.md", "two");
    h.out.clear();
    assert_eq!(h.run(&["share", "notes.md", "--new", "--json"]), 0);
    let v = h.json();
    assert_eq!(v["replaced"], false);
    assert_eq!(v["reused"], false);
    assert_eq!(v["path"], "/Quick Shares/notes copy.md");
    assert_eq!(f.file_text("notes.md").as_deref(), Some("one"));
    assert_eq!(f.file_text("notes copy.md").as_deref(), Some("two"));
    assert_eq!(f.with(|s| s.shares.len()), 2);
}

#[test]
fn expires_never_sets_no_expiry_and_fixes_a_reused_link() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "x");
    assert_eq!(h.run(&["share", "a.md", "--expires", "never"]), 0);
    let out = h.out.text();
    assert!(
        out.lines().nth(1).unwrap().ends_with("never expires"),
        "{out}"
    );
    assert!(f.with(|s| s.shares[0]["expires_at"].is_null()));
    // Same value: no PATCH.
    assert_eq!(h.run(&["share", "a.md", "--expires", "never"]), 0);
    assert!(!f.calls().iter().any(|c| c.method == "PATCH"));
    // Default expiry on the reused link is applied again.
    h.out.clear();
    assert_eq!(h.run(&["share", "a.md"]), 0);
    assert!(f.with(|s| s.shares[0]["expires_at"].is_string()));
    assert!(h.out.text().contains("(in 30 days)"));
    // A custom duration.
    h.out.clear();
    assert_eq!(h.run(&["share", "a.md", "--expires", "7d"]), 0);
    assert!(h.out.text().contains("(in 7 days)"));
}

#[test]
fn a_reused_link_that_cannot_be_shown_suggests_new() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "x");
    assert_eq!(h.run(&["share", "a.md"]), 0);
    f.with(|s| s.hide_url_on_reuse = true);
    assert_eq!(h.run(&["share", "a.md"]), 4);
    assert!(h.errs.text().contains("--new"));
}

#[test]
fn local_paths_win_unless_remote() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    // A Folio file and a local file with the same relative path.
    let docs = f.add_folder(&f.root_id(), "docs");
    f.add_file(&docs, "a.md", "remote");
    h.write("docs/a.md", "local");
    assert_eq!(h.run(&["share", "docs/a.md"]), 0);
    assert!(f.folder_id("Quick Shares").is_some());
    assert_eq!(f.with(|s| s.shares.len()), 1);

    // --remote shares the Folio path instead and creates nothing new.
    let f2 = FakeFolio::new();
    let mut h2 = harness(Some(&f2), &[], "");
    let docs = f2.add_folder(&f2.root_id(), "docs");
    f2.add_file(&docs, "a.md", "remote");
    h2.write("docs/a.md", "local");
    assert_eq!(h2.run(&["share", "docs/a.md", "--remote"]), 0);
    assert!(f2.folder_id("Quick Shares").is_none());
    assert_eq!(h2.out.text().trim(), f2.link());

    // No local file: the old behaviour; explicit local prefixes must exist.
    let mut h3 = harness(Some(&f2), &[], "");
    assert_eq!(h3.run(&["share", "/docs/a.md"]), 0);
    assert_eq!(h3.run(&["share", "./missing.md"]), 2);
    assert_eq!(h3.run(&["share", "/nope.md"]), 2);
}

#[test]
fn a_local_directory_is_pushed_and_shared_as_a_folder() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("proj/a.md", "A");
    h.write("proj/sub/b.md", "B");
    assert_eq!(h.run(&["share", "proj", "--json"]), 0);
    let v = h.json();
    assert_eq!(v["path"], "/Quick Shares/proj");
    assert_eq!(v["replaced"], false);
    assert_eq!(v["actions"].as_array().unwrap().len(), 2);
    assert_eq!(f.file_text("b.md").as_deref(), Some("B"));
    assert_eq!(f.with(|s| s.shares.len()), 1);

    // Again: replaced, never deletes, same link.
    h.write("proj/a.md", "A2");
    h.out.clear();
    assert_eq!(h.run(&["share", "./proj", "--json"]), 0);
    let v = h.json();
    assert_eq!(v["replaced"], true);
    assert_eq!(v["reused"], true);
    assert_eq!(f.file_text("a.md").as_deref(), Some("A2"));
    assert!(!f.calls().iter().any(|c| c.method == "DELETE"));
    assert_eq!(f.with(|s| s.shares.len()), 1);

    // --new: a unique folder name and a new link.
    h.out.clear();
    assert_eq!(h.run(&["share", "proj", "--new", "--json"]), 0);
    assert_eq!(h.json()["path"], "/Quick Shares/proj copy");
    assert_eq!(f.with(|s| s.shares.len()), 2);
}

#[test]
fn invalid_content_is_refused_before_any_write() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    h.write("bad.excalidraw", r#"{"type":"nope"}"#);
    assert_eq!(h.run(&["share", "bad.excalidraw"]), 4);
    assert!(f.folder_id("Quick Shares").is_none());
    h.write("big.md", &"x".repeat(2000));
    assert_eq!(h.run(&["share", "big.md"]), 4);
    assert!(h.errs.text().contains("file_too_large"));
}

#[test]
fn a_read_token_is_refused_before_any_write() {
    let f = FakeFolio::new();
    f.with(|s| s.scope = "read".into());
    let mut h = harness(Some(&f), &[], "");
    h.write("a.md", "x");
    assert_eq!(h.run(&["share", "a.md"]), 3);
    assert!(f.calls().iter().all(|c| c.method == "GET"));
}

#[test]
fn guests_cannot_quick_share() {
    let f = FakeFolio::new();
    let mut h = harness(
        Some(&f),
        &[("FOLIO_SHARE", "fols_SECRETSECRETSECRETSECRETSECRET1234")],
        "",
    );
    h.write("a.md", "x");
    assert_eq!(h.run(&["share", "a.md"]), 1);
    assert!(f.calls().is_empty());
}

#[test]
fn shares_quick_lists_only_links_under_quick_shares() {
    let f = FakeFolio::new();
    let mut h = harness(Some(&f), &[], "");
    // No folder yet: empty, and nothing is created.
    assert_eq!(h.run(&["shares", "--quick", "--json"]), 0);
    assert_eq!(h.json()["shares"].as_array().unwrap().len(), 0);
    assert!(f.folder_id("Quick Shares").is_none());
    assert!(!f.calls().iter().any(|c| c.method == "POST"));

    h.write("a.md", "x");
    assert_eq!(h.run(&["share", "a.md"]), 0);
    // A share elsewhere in My Files.
    let other = f.add_file(&f.root_id(), "other.md", "o");
    assert_eq!(h.run(&["share", "/other.md"]), 0);
    assert_eq!(f.with(|s| s.shares.len()), 2);
    let _ = other;

    h.out.clear();
    assert_eq!(h.run(&["shares", "--quick", "--json"]), 0);
    let v = h.json();
    let rows = v["shares"].as_array().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["path"], "/Quick Shares/a.md");
    assert_eq!(h.run(&["shares", "--quick", "/x"]), 1);
}
