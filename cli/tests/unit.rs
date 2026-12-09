use flate2::Compression;
use flate2::write::DeflateEncoder;
use folio::args::{hoist_globals, parse, split_share_flag};
use folio::commands::update::{archive_name, checksum_for, extract_executable, platform_id};
use folio::contract;
use folio::error::{exit_for_error, redact_tokens};
use folio::names::{basename, dirname, is_id, join_path, kind_of, name_problem, normalize_path};
use folio::share_ref::{ShareRef, parse_share_ref};
use folio::skills::{
    SkillFiles, bundled_skill_files, get_skill, list_skills, render_skill, resolve_ref,
};
use folio::tree::{Item, TreeIndex};
use folio::util::{human_size, iso_from_millis, parse_expires, parse_url};
use folio::validate::{content_problem, upload_problem};
use folio::wire::{FileDto, FolderDto, Limits};
use folio::zipx::{extract_zip, read_zip};
use std::io::Write;

fn v(args: &[&str]) -> Vec<String> {
    args.iter().map(|s| s.to_string()).collect()
}

// ---- args ----

#[test]
fn moves_global_options_given_before_the_command_after_it() {
    assert_eq!(
        hoist_globals(&v(&["--share", "L", "ls", "/a"])),
        v(&["ls", "/a", "--share", "L"])
    );
    assert_eq!(
        hoist_globals(&v(&["--json", "--share=L", "cat", "x"])),
        v(&["cat", "x", "--json", "--share=L"])
    );
    assert_eq!(hoist_globals(&v(&["ls", "--json"])), v(&["ls", "--json"]));
    assert_eq!(hoist_globals(&v(&["--json"])), v(&["--json"]));
}

#[test]
fn splits_share_into_guest_vs_bare() {
    let t = "https://x.test/s/fols_abcdefgh";
    assert_eq!(
        split_share_flag(&v(&["a.md", "--share", t]), true).unwrap(),
        v(&["a.md", &format!("--guest={t}")])
    );
    assert_eq!(
        split_share_flag(&v(&["a.md", "--share", "--edit"]), true).unwrap(),
        v(&["a.md", "--share", "--edit"])
    );
    assert!(
        split_share_flag(&v(&["--share"]), false)
            .unwrap_err()
            .message
            .contains("share link")
    );
    assert_eq!(
        split_share_flag(&v(&["--share=fols_abcdefgh"]), false).unwrap(),
        v(&["--guest=fols_abcdefgh"])
    );
    // after `--` everything is positional
    assert_eq!(
        split_share_flag(&v(&["--", "--share"]), false).unwrap(),
        v(&["--", "--share"])
    );
}

#[test]
fn rejects_unknown_flags_as_usage_errors() {
    let e = parse(&v(&["--nope"]), &[], None, None).unwrap_err();
    assert_eq!(e.exit, 1);
    assert_eq!(e.message, "Unknown option '--nope'");
    assert_eq!(
        parse(&v(&["-x"]), &[], None, None).unwrap_err().message,
        "Unknown option '-x'"
    );
}

#[test]
fn parses_like_node_parse_args() {
    use folio::args::{flag, flag_s, multi, string};
    let opts = [flag_s("recursive", 'R'), string("url"), multi("ref")];
    let p = parse(
        &v(&[
            "a", "-R", "--url", "-", "--ref=x", "--ref", "y", "--", "--lit",
        ]),
        &opts,
        None,
        None,
    )
    .unwrap();
    assert!(p.flag("recursive"));
    assert_eq!(p.str("url").as_deref(), Some("-"));
    assert_eq!(p.list("ref"), v(&["x", "y"]));
    assert_eq!(p.positionals, v(&["a", "--lit"]));
    assert!(
        parse(&v(&["--url"]), &opts, None, None)
            .unwrap_err()
            .message
            .contains("argument missing")
    );
    assert!(
        parse(&v(&["--url", "-x"]), &opts, None, None)
            .unwrap_err()
            .message
            .contains("ambiguous")
    );
    assert!(
        parse(&v(&["--json=1"]), &opts, None, None)
            .unwrap_err()
            .message
            .contains("does not take an argument")
    );
    assert!(parse(&v(&["-Rh"]), &opts, None, None).unwrap().flag("help"));
    assert_eq!(
        parse(&v(&["a", "b"]), &opts, None, Some(1))
            .unwrap_err()
            .message,
        "Unexpected argument \"b\""
    );
    assert_eq!(
        parse(&[], &opts, Some(1), None).unwrap_err().message,
        "Missing argument (see --help)"
    );
    let _ = flag("x");
}

#[test]
fn parses_expiries() {
    assert_eq!(parse_expires("7d", 0).unwrap(), "1970-01-08T00:00:00.000Z");
    assert_eq!(parse_expires("2h", 0).unwrap(), "1970-01-01T02:00:00.000Z");
    assert_eq!(parse_expires("30m", 0).unwrap(), "1970-01-01T00:30:00.000Z");
    assert_eq!(parse_expires("2w", 0).unwrap(), "1970-01-15T00:00:00.000Z");
    assert_eq!(
        parse_expires("2026-03-04", 0).unwrap(),
        "2026-03-04T00:00:00.000Z"
    );
    assert_eq!(
        parse_expires("2026-03-04T10:20:30Z", 0).unwrap(),
        "2026-03-04T10:20:30.000Z"
    );
    assert_eq!(
        parse_expires("2026-03-04T10:20:30+02:00", 0).unwrap(),
        "2026-03-04T08:20:30.000Z"
    );
    assert!(parse_expires("soon", 0).is_err());
    assert_eq!(
        iso_from_millis(1_700_000_000_123),
        "2023-11-14T22:13:20.123Z"
    );
}

#[test]
fn maps_error_codes_to_exit_codes() {
    assert_eq!(exit_for_error(Some("not_found"), 404), 2);
    assert_eq!(exit_for_error(Some("unauthorized"), 401), 3);
    assert_eq!(exit_for_error(Some("name_conflict"), 409), 4);
    assert_eq!(exit_for_error(Some("internal"), 500), 5);
    assert_eq!(exit_for_error(None, 418), 4);
    assert_eq!(exit_for_error(None, 502), 5);
    assert_eq!(exit_for_error(None, 429), 5);
}

#[test]
fn parses_share_refs() {
    assert_eq!(
        parse_share_ref("https://f.test/s/fols_abc123/sub").unwrap(),
        ShareRef {
            token: "fols_abc123".into(),
            base_url: Some("https://f.test".into())
        }
    );
    assert_eq!(
        parse_share_ref("https://f.test/prefix/s/fols_abc123")
            .unwrap()
            .base_url
            .as_deref(),
        Some("https://f.test/prefix")
    );
    assert_eq!(
        parse_share_ref("fols_abc123").unwrap(),
        ShareRef {
            token: "fols_abc123".into(),
            base_url: None
        }
    );
    assert!(parse_share_ref("nope").is_err());
}

#[test]
fn redacts_tokens() {
    assert_eq!(
        redact_tokens("see https://x/s/fols_SECRETSECRET1234 now", &[]),
        "see https://x/s/fols_SECR… now"
    );
    assert_eq!(redact_tokens("folt_ABCDEFGHIJ", &[]), "folt_ABCD…");
    assert_eq!(
        redact_tokens("fols_ab and fols_abcde", &[]),
        "fols_ab and fols_abcd…"
    );
    assert_eq!(
        redact_tokens("x ZZZZZZZZZZZZ y", &["ZZZZZZZZZZZZ".to_string()]),
        "x ZZZZZZZZZ… y"
    );
    // idempotent
    let once = redact_tokens("fols_SECRETSECRET1234", &[]);
    assert_eq!(redact_tokens(&once, &[]), once);
}

#[test]
fn parses_urls() {
    let u = parse_url("HTTPS://Folio.Example.com:443/base/?q=1#x").unwrap();
    assert_eq!(
        (u.origin.as_str(), u.pathname.as_str()),
        ("https://folio.example.com", "/base/")
    );
    assert_eq!(
        parse_url("http://127.0.0.1:8787").unwrap().origin,
        "http://127.0.0.1:8787"
    );
    assert!(
        parse_url("ftp://x")
            .unwrap_err()
            .message
            .contains("http://")
    );
    assert!(
        parse_url("localhost:8787")
            .unwrap_err()
            .message
            .contains("http://")
    );
    assert!(
        parse_url("not a url")
            .unwrap_err()
            .message
            .contains("not a valid URL")
    );
    assert!(parse_url("https://").is_err());
    assert_eq!(
        folio::config::normalize_url("https://a.test/x//").unwrap(),
        "https://a.test/x"
    );
}

#[test]
fn formats_sizes_like_the_typescript_cli() {
    assert_eq!(human_size(0), "0 B");
    assert_eq!(human_size(1023), "1023 B");
    assert_eq!(human_size(1024), "1.0 KB");
    assert_eq!(human_size(1280), "1.3 KB"); // JS toFixed rounds half up
    assert_eq!(human_size(10 * 1024), "10 KB");
    assert_eq!(human_size(1024 * 1024 * 3 / 2), "1.5 MB");
    assert_eq!(human_size(5 * 1024 * 1024 * 1024 * 1024), "5120 GB");
}

#[test]
fn checks_names_and_paths() {
    assert_eq!(name_problem("ok.md"), None);
    assert!(name_problem(" a").unwrap().contains("whitespace"));
    assert!(name_problem("").unwrap().contains("required"));
    assert!(name_problem("a/b").unwrap().contains("slashes"));
    assert!(name_problem("..").unwrap().contains("not a valid name"));
    assert!(name_problem("a\u{7}b").unwrap().contains("control"));
    assert!(name_problem(&"x".repeat(256)).unwrap().contains("too long"));
    assert_eq!(name_problem(&"x".repeat(255)), None);
    assert_eq!(normalize_path("a//b/./c/../d/"), "/a/b/d");
    assert_eq!(normalize_path("/../.."), "/");
    assert_eq!(join_path(&["/a", "b/c"]), "/a/b/c");
    assert_eq!(
        (dirname("/a/b"), basename("/a/b")),
        ("/a".to_string(), "b".to_string())
    );
    assert_eq!(
        (dirname("/a"), basename("/a")),
        ("/".to_string(), "a".to_string())
    );
    assert_eq!(
        (dirname("/"), basename("/")),
        ("/".to_string(), String::new())
    );
    assert_eq!(kind_of("A.MD"), "markdown");
    assert_eq!(kind_of("x.tsv"), "sheet");
    assert_eq!(kind_of(".md"), "file");
    assert_eq!(kind_of("noext"), "file");
    assert!(is_id('f', &format!("f_{}", "0".repeat(26))));
    assert!(!is_id('f', &format!("d_{}", "0".repeat(26))));
    assert!(!is_id('f', "f_short"));
    assert!(!is_id('d', &format!("d_{}", "I".repeat(26)))); // I is not Crockford base32
}

#[test]
fn finds_checksums() {
    let h = "a".repeat(64);
    assert_eq!(
        checksum_for(
            &format!("{h}  folio-linux-x64.tar.gz\n"),
            "folio-linux-x64.tar.gz"
        ),
        Some(h.clone())
    );
    assert_eq!(
        checksum_for(
            &format!("{h} *folio-linux-x64.tar.gz\n"),
            "folio-linux-x64.tar.gz"
        ),
        Some(h.clone())
    );
    assert_eq!(
        checksum_for(&format!("{h}  other\n"), "folio-linux-x64.tar.gz"),
        None
    );
    assert_eq!(platform_id("windows", "x64"), "windows-x64");
    assert_eq!(archive_name("windows-x64"), "folio-windows-x64.zip");
    assert_eq!(archive_name("linux-arm64"), "folio-linux-arm64.tar.gz");
}

// ---- path resolution ----

fn folder(id: &str, parent: Option<&str>, name: &str) -> FolderDto {
    FolderDto {
        id: id.into(),
        parent_id: parent.map(Into::into),
        name: name.into(),
        updated_at: "t".into(),
        builtin: None,
    }
}
fn file(id: &str, folder: &str, name: &str) -> FileDto {
    FileDto {
        id: id.into(),
        folder_id: folder.into(),
        name: name.into(),
        kind: "markdown".into(),
        hash: "h".into(),
        size: 1,
        updated_at: "t".into(),
    }
}

#[test]
fn resolves_paths_and_ids() {
    let id = |p: char, n: u32| format!("{p}_{n:026}");
    let (root, docs, sub, a) = (id('d', 1), id('d', 2), id('d', 3), id('f', 4));
    let index = TreeIndex::new(
        &root,
        vec![
            folder(&root, None, ""),
            folder(&docs, Some(&root), "docs"),
            folder(&sub, Some(&docs), "sub"),
        ],
        vec![file(&a, &sub, "a.md")],
    );
    assert!(matches!(index.resolve("/"), Some(Item::Folder { .. })));
    assert!(
        matches!(index.resolve("/docs/sub/a.md"), Some(Item::File { path, .. }) if path == "/docs/sub/a.md")
    );
    assert!(matches!(
        index.resolve("docs//sub/../sub/a.md"),
        Some(Item::File { .. })
    ));
    assert!(matches!(index.resolve(&a), Some(Item::File { path, .. }) if path == "/docs/sub/a.md"));
    assert!(matches!(index.resolve(&docs), Some(Item::Folder { path, .. }) if path == "/docs"));
    assert!(index.resolve("/docs/missing").is_none());
    assert!(index.resolve("/docs/sub/a.md/deeper").is_none());
    let walked: Vec<String> = index
        .walk(&root)
        .iter()
        .map(|i| i.path().to_string())
        .collect();
    assert_eq!(walked, vec!["/docs", "/docs/sub", "/docs/sub/a.md"]);
    let mut index = index;
    index.remove_folder(&docs);
    assert!(index.resolve("/docs").is_none());
    assert!(index.resolve(&a).is_none());
}

// ---- validators ----

#[test]
fn validates_excalidraw() {
    assert_eq!(
        content_problem("a.excalidraw", br#"{"type":"excalidraw","elements":[]}"#),
        None
    );
    assert!(
        content_problem("a.excalidraw", br#"{"type":"x","elements":[]}"#)
            .unwrap()
            .contains("excalidraw")
    );
    assert!(
        content_problem("a.excalidraw", br#"{"type":"excalidraw"}"#)
            .unwrap()
            .contains("elements")
    );
    assert!(
        content_problem("a.excalidraw", b"nope")
            .unwrap()
            .contains("JSON")
    );
    assert!(
        content_problem("a.excalidraw", b"[]")
            .unwrap()
            .contains("excalidraw")
    );
    assert_eq!(
        content_problem(
            "a.excalidraw",
            b"\xef\xbb\xbf{\"type\":\"excalidraw\",\"elements\":[]}"
        ),
        None
    );
}

#[test]
fn validates_drawio() {
    let ok = |s: &str| content_problem("a.drawio", s.as_bytes());
    assert_eq!(
        ok(r#"<?xml version="1.0"?><!-- c --><mxfile><diagram/></mxfile>"#),
        None
    );
    assert_eq!(ok("<mxGraphModel><root/></mxGraphModel>"), None);
    assert_eq!(ok("<!DOCTYPE x>\n<mxfile/>"), None);
    assert_eq!(ok("<mxfile host=\"x\"><diagram/></mxfile>"), None);
    assert!(ok("<html></html>").unwrap().contains("mxfile"));
    assert!(ok("<mxfile><diagram>").unwrap().contains("closed"));
    assert!(ok("<mxfileX/>").unwrap().contains("mxfile"));
}

#[test]
fn checks_names_sizes_and_no_validate() {
    let limits = Limits {
        max_file_bytes: 4,
        ..contract::get().default_limits.clone()
    };
    assert!(
        upload_problem("a/b.md", b"x", true, &limits)
            .unwrap()
            .message
            .contains("slash")
    );
    assert!(
        upload_problem("a.md", b"12345", true, &limits)
            .unwrap()
            .message
            .contains("limit")
    );
    assert!(upload_problem("a.drawio", b"x", false, &limits).is_none());
    assert!(upload_problem("a.drawio", b"x", true, &limits).is_some());
}

#[test]
fn a_file_name_containing_limit_is_not_a_size_error() {
    // The TypeScript CLI told size errors apart by looking for "limit" in the message.
    use folio::validate::ProblemKind;
    let limits = contract::get().default_limits.clone();
    let p = upload_problem("limits.drawio", b"x", true, &limits).unwrap();
    assert_eq!(p.kind, ProblemKind::Content);
}

#[test]
fn every_bundled_template_passes_the_local_validators() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("skill-data");
    let mut templates = Vec::new();
    fn walk(d: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
        for e in std::fs::read_dir(d).unwrap() {
            let p = e.unwrap().path();
            if p.is_dir() {
                walk(&p, out);
            } else if p.components().any(|c| c.as_os_str() == "templates") {
                out.push(p);
            }
        }
    }
    walk(&dir, &mut templates);
    assert!(!templates.is_empty());
    for p in templates {
        let name = p.file_name().unwrap().to_string_lossy().to_string();
        let bytes = std::fs::read(&p).unwrap();
        let problem = upload_problem(&name, &bytes, true, &contract::get().default_limits);
        assert!(problem.is_none(), "{name}: {problem:?}");
    }
}

// ---- skills ----

fn demo() -> SkillFiles {
    [
        (
            "demo/SKILL.md",
            "---\nname: demo\ndescription: A demo skill.\n---\n# Demo\n",
        ),
        ("demo/references/excalidraw.md", "EXC"),
        ("demo/references/drawio.md", "DRAW"),
        ("demo/templates/diagram.excalidraw", "{}"),
        ("demo/templates/diagram.drawio", "<x/>"),
        ("demo/templates/doc.md", "DOC"),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v.to_string()))
    .collect()
}

#[test]
fn lists_skills_with_descriptions() {
    let skills = list_skills(&demo());
    assert_eq!(skills[0].name, "demo");
    assert_eq!(skills[0].description, "A demo skill.");
    assert_eq!(
        skills[0].references,
        vec!["references/drawio.md", "references/excalidraw.md"]
    );
    let mut files = demo();
    files.insert(
        "demo/SKILL.md".into(),
        "---\nname: demo\n---\n\n# Title\n\nFirst line.\n".into(),
    );
    assert_eq!(list_skills(&files)[0].description, "First line.");
    files.insert(
        "demo/SKILL.md".into(),
        "---\ndescription: \"Quoted\"\n---\n".into(),
    );
    assert_eq!(list_skills(&files)[0].description, "Quoted");
}

#[test]
fn resolves_ref_by_bare_name_filename_and_relative_path() {
    let f = demo();
    let r = |x: &str| resolve_ref(&f, "demo", x);
    assert_eq!(r("excalidraw").unwrap(), "references/excalidraw.md");
    assert_eq!(
        r("references/excalidraw.md").unwrap(),
        "references/excalidraw.md"
    );
    assert_eq!(
        r("demo/references/excalidraw.md").unwrap(),
        "references/excalidraw.md"
    );
    assert_eq!(r("./references/drawio.md").unwrap(), "references/drawio.md");
    assert_eq!(
        r("diagram.excalidraw").unwrap(),
        "templates/diagram.excalidraw"
    );
    assert_eq!(
        r("templates/diagram.drawio").unwrap(),
        "templates/diagram.drawio"
    );
    assert_eq!(r("doc").unwrap(), "templates/doc.md");
    assert!(r("diagram").unwrap_err().message.contains("ambiguous"));
    assert_eq!(r("diagram").unwrap_err().exit, 1);
    let e = r("nope").unwrap_err();
    assert!(e.message.contains("No reference"));
    assert_eq!(e.exit, 2);
    assert!(
        get_skill(&f, "zzz", &[], false)
            .unwrap_err()
            .message
            .contains("No skill")
    );
}

#[test]
fn get_returns_skill_md_by_default_refs_with_ref_and_everything_with_full() {
    let f = demo();
    assert!(render_skill(&get_skill(&f, "demo", &[], false).unwrap()).contains("# Demo"));
    assert_eq!(
        render_skill(&get_skill(&f, "demo", &["excalidraw".into()], false).unwrap()),
        "EXC"
    );
    let two =
        render_skill(&get_skill(&f, "demo", &["excalidraw".into(), "doc".into()], false).unwrap());
    assert_eq!(
        two,
        "=== references/excalidraw.md ===\nEXC\n\n=== templates/doc.md ===\nDOC\n"
    );
    assert_eq!(get_skill(&f, "demo", &[], true).unwrap().files.len(), 6);
    // duplicates collapse
    assert_eq!(
        get_skill(
            &f,
            "demo",
            &["doc".into(), "templates/doc.md".into()],
            false
        )
        .unwrap()
        .files
        .len(),
        1
    );
}

#[test]
fn works_on_the_real_bundled_data() {
    let real = bundled_skill_files();
    let skills = list_skills(&real);
    assert_eq!(skills[0].name, "folio");
    for r in [
        "excalidraw",
        "diagram.excalidraw",
        "references/excalidraw.md",
        "templates/diagram.excalidraw",
    ] {
        assert!(resolve_ref(&real, "folio", r).is_ok(), "{r}");
    }
    let on_disk = std::fs::read_to_string(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("skill-data/folio/SKILL.md"),
    )
    .unwrap();
    assert_eq!(real["folio/SKILL.md"], on_disk);
}

// ---- zip and archives ----

pub fn make_zip(entries: &[(&str, &[u8])], deflate: bool) -> Vec<u8> {
    let mut out = Vec::new();
    let mut central = Vec::new();
    for (name, data) in entries {
        let (method, body): (u16, Vec<u8>) = if deflate && !name.ends_with('/') {
            let mut e = DeflateEncoder::new(Vec::new(), Compression::default());
            e.write_all(data).unwrap();
            (8, e.finish().unwrap())
        } else {
            (0, data.to_vec())
        };
        let offset = out.len() as u32;
        let mut local = Vec::new();
        local.extend(0x04034b50u32.to_le_bytes());
        local.extend([20, 0, 0, 0]);
        local.extend(method.to_le_bytes());
        local.extend([0u8; 8]);
        local.extend((body.len() as u32).to_le_bytes());
        local.extend((data.len() as u32).to_le_bytes());
        local.extend((name.len() as u16).to_le_bytes());
        local.extend([0, 0]);
        local.extend(name.as_bytes());
        out.extend(&local);
        out.extend(&body);
        central.extend(0x02014b50u32.to_le_bytes());
        central.extend([20, 0, 20, 0, 0, 0]);
        central.extend(method.to_le_bytes());
        central.extend([0u8; 8]);
        central.extend((body.len() as u32).to_le_bytes());
        central.extend((data.len() as u32).to_le_bytes());
        central.extend((name.len() as u16).to_le_bytes());
        central.extend([0u8; 12]);
        central.extend(offset.to_le_bytes());
        central.extend(name.as_bytes());
    }
    let cd_offset = out.len() as u32;
    out.extend(&central);
    out.extend(0x06054b50u32.to_le_bytes());
    out.extend([0u8; 4]);
    out.extend((entries.len() as u16).to_le_bytes());
    out.extend((entries.len() as u16).to_le_bytes());
    out.extend((central.len() as u32).to_le_bytes());
    out.extend(cd_offset.to_le_bytes());
    out.extend([0, 0]);
    out
}

#[test]
fn reads_stored_and_deflated_zip_entries_and_extracts_safely() {
    for deflate in [false, true] {
        let zip = make_zip(
            &[
                ("d/", b""),
                ("d/a.md", b"hello hello hello"),
                ("b.txt", b"B"),
            ],
            deflate,
        );
        let entries = read_zip(&zip).unwrap();
        assert_eq!(entries.len(), 3);
        assert!(entries[0].is_dir);
        assert_eq!(entries[1].data, b"hello hello hello");
        let tmp = tempfile::tempdir().unwrap();
        let written = extract_zip(&zip, &tmp.path().join("out")).unwrap();
        assert_eq!(written.len(), 2);
        assert_eq!(
            std::fs::read_to_string(tmp.path().join("out/d/a.md")).unwrap(),
            "hello hello hello"
        );
    }
    let tmp = tempfile::tempdir().unwrap();
    for evil in ["../evil.txt", "/tmp/evil.txt", "a/../../evil.txt"] {
        let zip = make_zip(&[(evil, b"x")], false);
        let e = extract_zip(&zip, &tmp.path().join("out")).unwrap_err();
        assert!(e.message.contains("unsafe path"), "{evil}: {}", e.message);
    }
    assert!(read_zip(b"not a zip").is_err());
    assert!(read_zip(&[]).is_err());
}

#[test]
fn extracts_the_executable_from_release_archives() {
    let zip = make_zip(&[("folio.exe", b"EXE")], true);
    assert_eq!(
        extract_executable(&zip, "folio-windows-x64.zip", "folio.exe").unwrap(),
        b"EXE"
    );
    assert!(extract_executable(&zip, "folio-windows-x64.zip", "other.exe").is_err());

    let mut tar_bytes = Vec::new();
    {
        let gz = flate2::write::GzEncoder::new(&mut tar_bytes, Compression::default());
        let mut b = tar::Builder::new(gz);
        let mut h = tar::Header::new_gnu();
        h.set_size(3);
        h.set_mode(0o755);
        h.set_cksum();
        b.append_data(&mut h, "folio", &b"ELF"[..]).unwrap();
        b.into_inner().unwrap().finish().unwrap();
    }
    assert_eq!(
        extract_executable(&tar_bytes, "folio-linux-x64.tar.gz", "folio").unwrap(),
        b"ELF"
    );
    assert!(extract_executable(b"garbage", "folio-linux-x64.tar.gz", "folio").is_err());
}

#[test]
fn unique_name_follows_the_shared_copy_scheme() {
    use folio::names::unique_name;
    let taken = vec!["notes.md".to_string(), "notes copy.md".to_string()];
    assert_eq!(unique_name(&taken, "other.md"), "other.md");
    assert_eq!(unique_name(&taken, "notes.md"), "notes copy 2.md");
    assert_eq!(unique_name(&["dir".to_string()], "dir"), "dir copy");
    assert_eq!(unique_name(&[".env".to_string()], ".env"), ".env copy");
}
