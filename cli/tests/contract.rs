//! The serde types the CLI uses must fit the JSON Schemas generated from `shared/` (`cli/contract.json`):
//! - responses: every field the struct reads exists in the schema, and every non-Option field is required there;
//! - requests: every field the CLI sends exists in the schema, and every required schema field is sent.
use folio::contract;
use folio::wire::*;
use serde_json::Value;

fn contract_json() -> Value {
    serde_json::from_str(include_str!("../contract.json")).unwrap()
}

/// Walk `Schema/prop/prop…`; `[]` steps into array items, `{type=x}` picks a `oneOf` member by its `type` const.
fn schema_at(path: &str) -> Value {
    let c = contract_json();
    let mut parts = path.split('/');
    let mut cur = c["schemas"][parts.next().unwrap()].clone();
    for part in parts {
        cur = match part {
            "[]" => cur["items"].clone(),
            p if p.starts_with("{type=") => {
                let want = p.trim_start_matches("{type=").trim_end_matches('}');
                let alts = cur["oneOf"]
                    .as_array()
                    .or(cur["anyOf"].as_array())
                    .expect("no alternatives");
                alts.iter()
                    .find(|a| a["properties"]["type"]["const"] == want)
                    .unwrap_or_else(|| panic!("no alternative with type {want} at {path}"))
                    .clone()
            }
            p => {
                let v = cur["properties"][p].clone();
                assert!(!v.is_null(), "{path}: no property {p}");
                // `T | null` fields come as anyOf [object, null].
                match v["anyOf"].as_array() {
                    Some(alts) => alts
                        .iter()
                        .find(|a| a["type"] == "object")
                        .cloned()
                        .unwrap_or(v),
                    None => v,
                }
            }
        };
    }
    cur
}

fn names(v: &Value) -> Vec<String> {
    v.as_array()
        .map(|a| a.iter().map(|x| x.as_str().unwrap().to_string()).collect())
        .unwrap_or_default()
}

fn check_response(path: &str, fields: Vec<(&'static str, bool)>) {
    let schema = schema_at(path);
    let props = schema["properties"]
        .as_object()
        .unwrap_or_else(|| panic!("{path}: no properties"));
    let required = names(&schema["required"]);
    for (field, is_required) in fields {
        assert!(
            props.contains_key(field),
            "{path}: the CLI reads `{field}` but the schema has no such property"
        );
        if is_required {
            assert!(
                required.iter().any(|r| r == field),
                "{path}: `{field}` is not optional in the CLI but the schema does not require it"
            );
        }
    }
}

fn check_request(path: &str, fields: Vec<(&'static str, bool)>) {
    let schema = schema_at(path);
    let props = schema["properties"].as_object().unwrap();
    for (field, _) in &fields {
        assert!(
            props.contains_key(*field),
            "{path}: the CLI sends `{field}` but the schema has no such property"
        );
    }
    for r in names(&schema["required"]) {
        assert!(
            fields.iter().any(|(f, _)| *f == r),
            "{path}: the schema requires `{r}` but the CLI does not send it"
        );
    }
}

#[test]
fn constants_load_from_the_contract() {
    let c = contract::get();
    assert_eq!(c.api_token_prefix, "folt_");
    assert_eq!(c.share_token_prefix, "fols_");
    assert_eq!(c.share_path_prefix, "/s/");
    assert_eq!(c.csrf_header, "X-Folio-Client");
    assert_eq!(c.max_name_length, 255);
    assert_eq!(c.extension_kinds[".excalidraw"], "excalidraw");
    assert_eq!(c.error_status["name_conflict"], 409);
    assert!(c.default_limits.max_file_bytes > 0);
    // The embedded constants are the file's constants.
    let full = contract_json();
    assert_eq!(full["constants"]["MAX_NAME_LENGTH"], 255);
    assert_eq!(
        full["constants"]["ID_PREFIXES"].as_array().unwrap().len(),
        c.id_prefixes.len()
    );
}

#[test]
fn responses_fit_the_schemas() {
    check_response("MeResponse", MeResponse::fields());
    check_response("MeResponse/user", User::fields());
    check_response("MeResponse/limits", Limits::fields());
    check_response("MeResponse/token", TokenInfo::fields());
    check_response("TreeResponse", TreeResponse::fields());
    check_response("TreeResponse/folders/[]", FolderDto::fields());
    check_response("TreeResponse/files/[]", FileDto::fields());
    check_response("FolderDto", FolderDto::fields());
    check_response("FileDto", FileDto::fields());
    check_response("ShareDto", ShareDto::fields());
    check_response("ListSharesResponse", ListSharesResponse::fields());
    check_response("ListSharesResponse/shares/[]", ShareDto::fields());
    check_response("CreateShareResponse", CreateShareResponse::fields());
    check_response("CreateShareResponse/share", ShareDto::fields());
    check_response("ContentSaveResponse", ContentSaveResponse::fields());
    check_response("ContentSaveResponse/file", FileDto::fields());
    check_response("CopyFolderResponse", CopyFolderResponse::fields());
    check_response("CopyFolderResponse/folders/[]", FolderDto::fields());
    check_response("PublicShareResponse", PublicShareResponse::fields());
    check_response("PublicShareResponse/share", PublicShare::fields());
    check_response(
        "PublicShareResponse/target/{type=folder}",
        FolderDto::fields(),
    );
    check_response("PublicShareResponse/target/{type=file}", FileDto::fields());
    check_response("PublicShareResponse/tree", PublicTree::fields());
    check_response("PublicShareResponse/tree/folders/[]", FolderDto::fields());
    check_response("PublicShareResponse/tree/files/[]", FileDto::fields());
    check_response("ErrorEnvelope", ErrorEnvelope::fields());
    check_response("ErrorEnvelope/error", ErrorBody::fields());
}

#[test]
fn requests_fit_the_schemas() {
    check_request("CreateShareBody", CreateShareBody::fields());
    check_request("PatchShareBody", PatchShareBody::fields());
    check_request("CreateFolderBody", CreateFolderBody::fields());
    check_request("PatchFolderBody", PatchFolderBody::fields());
    check_request("CreateFileQuery", CreateFileQuery::fields());
    check_request("PatchFileBody", PatchFileBody::fields());
    check_request("CopyFileBody", CopyFileBody::fields());
    check_request("CopyFolderBody", CopyFolderBody::fields());
}

#[test]
fn unknown_fields_are_ignored_and_optional_ones_may_be_missing() {
    let f: FileDto = serde_json::from_value(serde_json::json!({
        "id": "f_1", "folder_id": "d_1", "name": "a.md", "kind": "markdown", "hash": "h", "size": 1,
        "updated_at": "t", "brand_new_field": { "x": 1 },
    }))
    .unwrap();
    assert_eq!(f.name, "a.md");
    let d: FolderDto = serde_json::from_value(serde_json::json!({
        "id": "d_1", "name": "n", "updated_at": "t", "extra": true,
    }))
    .unwrap();
    assert!(d.parent_id.is_none());
    // A missing required field is an error.
    assert!(serde_json::from_value::<FileDto>(serde_json::json!({ "id": "f_1" })).is_err());
}

#[test]
fn the_wire_macro_marks_optional_fields() {
    let fields = FolderDto::fields();
    assert!(fields.contains(&("id", true)));
    assert!(fields.contains(&("parent_id", false)));
    assert!(ShareDto::fields().contains(&("last_used_at", false)));
}
