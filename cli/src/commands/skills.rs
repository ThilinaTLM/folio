use crate::args::{self, parse};
use crate::ctx::Ctx;
use crate::error::{Result, usage};
use crate::output::{emit, emit_line};
use crate::skills::{
    SkillFiles, bundled_skill_files, get_skill, install_stub, list_skills, materialize,
    render_skill,
};
use crate::version::VERSION;
use serde_json::json;

pub fn skills(argv: &[String], ctx: &mut Ctx) -> Result<()> {
    skills_with(argv, ctx, &bundled_skill_files())
}

pub fn skills_with(argv: &[String], ctx: &mut Ctx, files: &SkillFiles) -> Result<()> {
    let (sub, rest) = match argv.split_first() {
        Some((s, r)) => (s.as_str(), r),
        None => ("", argv),
    };
    match sub {
        "list" => {
            parse(rest, &[], None, Some(0))?;
            let skills = list_skills(files);
            let lines: Vec<String> = skills
                .iter()
                .map(|s| format!("{}  {}", s.name, s.description))
                .collect();
            emit(ctx, &json!({ "skills": skills }), &lines);
        }
        "get" => {
            let p = parse(
                rest,
                &[args::multi("ref"), args::flag("full")],
                Some(1),
                Some(1),
            )?;
            let out = get_skill(files, &p.positionals[0], &p.list("ref"), p.flag("full"))?;
            emit_line(ctx, &serde_json::to_value(&out)?, render_skill(&out));
        }
        "path" => {
            let p = parse(rest, &[], None, Some(1))?;
            let root = ctx.cache_dir().join("skills").join(VERSION);
            let root = crate::util::resolve(&ctx.cwd, root);
            materialize(files, &root)?;
            let path = match p.positionals.first() {
                Some(x) => crate::util::resolve(&root, x),
                None => root,
            };
            let path = path.display().to_string();
            emit_line(ctx, &json!({ "path": path }), path.clone());
        }
        "install" => {
            let p = parse(
                rest,
                &[args::string("dir"), args::flag("force")],
                None,
                Some(0),
            )?;
            let dir = ctx.resolve(
                p.str("dir")
                    .unwrap_or_else(|| ".claude/skills/folio".into()),
            );
            let path = install_stub(&dir, p.flag("force"))?.display().to_string();
            emit_line(ctx, &json!({ "path": path }), format!("Wrote {path}"));
        }
        _ => {
            return Err(usage(
                "Usage: folio skills list | get <name> [--ref <r>]… [--full] | path [name] | install [--dir <d>]",
            ));
        }
    }
    Ok(())
}
