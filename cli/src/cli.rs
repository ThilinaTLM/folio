//! Command table, help text and the top-level `run`.
use crate::args::{hoist_globals, split_share_flag};
use crate::commands::{auth, files, share, skills, sync, update};
use crate::ctx::Ctx;
use crate::error::{CliError, EXIT_OK, EXIT_SERVER, EXIT_USAGE, Result, usage};
use crate::version::version_line;
use serde_json::json;

type Handler = fn(&[String], &mut Ctx) -> Result<()>;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Guest {
    No,
    /// Accepts `--share <link|token>` (guest mode).
    Flag,
    /// Same, and a bare `--share` stays (push: print a view link).
    FlagOrBare,
}

struct Command {
    name: &'static str,
    run: Handler,
    usage: &'static str,
    guest: Guest,
}

const COMMANDS: &[Command] = &[
    Command {
        name: "login",
        run: auth::login,
        usage: "folio login [--url <url>] [--token <folt_…>]   (token also from stdin)",
        guest: Guest::No,
    },
    Command {
        name: "logout",
        run: auth::logout,
        usage: "folio logout",
        guest: Guest::No,
    },
    Command {
        name: "whoami",
        run: auth::whoami,
        usage: "folio whoami",
        guest: Guest::No,
    },
    Command {
        name: "ls",
        run: files::ls,
        usage: "folio ls [path] [-R]",
        guest: Guest::Flag,
    },
    Command {
        name: "cat",
        run: files::cat,
        usage: "folio cat <path>",
        guest: Guest::Flag,
    },
    Command {
        name: "push",
        run: files::push,
        usage: "folio push <local…|-> [dest[/]] [--share [--edit] [--label l] [--expires 7d]] [--mkdir] [--no-validate]",
        guest: Guest::FlagOrBare,
    },
    Command {
        name: "pull",
        run: files::pull,
        usage: "folio pull <path> [local] [--zip]",
        guest: Guest::Flag,
    },
    Command {
        name: "mkdir",
        run: files::mkdir,
        usage: "folio mkdir [-p] <path…>",
        guest: Guest::Flag,
    },
    Command {
        name: "mv",
        run: files::mv,
        usage: "folio mv <src…> <dest>",
        guest: Guest::No,
    },
    Command {
        name: "cp",
        run: files::cp,
        usage: "folio cp <src> <dest>",
        guest: Guest::No,
    },
    Command {
        name: "rm",
        run: files::rm,
        usage: "folio rm [-r] <path…>   (moves to the trash)",
        guest: Guest::Flag,
    },
    Command {
        name: "share",
        run: share::share,
        usage: "folio share <path> [--new] [--expires 7d|never] [--edit] [--label l] [--remote]   (an existing local file or folder is quick-shared into /Quick Shares; --remote forces a Folio path)",
        guest: Guest::No,
    },
    Command {
        name: "shares",
        run: share::shares,
        usage: "folio shares [path | --quick]",
        guest: Guest::No,
    },
    Command {
        name: "unshare",
        run: share::unshare,
        usage: "folio unshare <share-id>",
        guest: Guest::No,
    },
    Command {
        name: "open",
        run: files::open,
        usage: "folio open <path> [--browser]",
        guest: Guest::No,
    },
    Command {
        name: "sync",
        run: sync::sync,
        usage: "folio sync <local-dir> <dest> [--delete] [--dry-run] [--no-validate]",
        guest: Guest::No,
    },
    Command {
        name: "update",
        run: update::update,
        usage: "folio update [--check]",
        guest: Guest::No,
    },
    Command {
        name: "skills",
        run: skills::skills,
        usage: "folio skills list | get <name> [--ref <r>]… [--full] | path [name] | install [--dir <d>] [--force]",
        guest: Guest::No,
    },
];

pub fn help_text() -> String {
    let mut lines = vec![
        version_line(),
        String::new(),
        "Usage: folio <command> [options]   (add --json for machine output)".to_string(),
        String::new(),
    ];
    lines.extend(COMMANDS.iter().map(|c| format!("  {}", c.usage)));
    lines.push(String::new());
    lines.push(
        "Guest mode: --share <link|token> (or FOLIO_SHARE) on ls, cat, pull, push, mkdir, rm."
            .into(),
    );
    lines.push("Env: FOLIO_URL, FOLIO_TOKEN, FOLIO_SHARE.  Exit codes: 0 ok, 1 usage, 2 not found, 3 auth, 4 conflict/validation, 5 server/network.".into());
    lines.join("\n")
}

/// Run the CLI; returns the exit code. Never panics on bad input.
pub fn run(argv: &[String], ctx: &mut Ctx) -> i32 {
    let saved_secrets = ctx.secrets.clone();
    let wants_json = argv.iter().any(|a| a == "--json");
    ctx.json = wants_json;
    let code = match dispatch(argv, ctx) {
        Ok(code) => code,
        Err(e) => report(&e, ctx, wants_json),
    };
    ctx.secrets = saved_secrets;
    code
}

fn dispatch(argv: &[String], ctx: &mut Ctx) -> Result<i32> {
    let hoisted = hoist_globals(argv);
    let Some((name, rest)) = hoisted.split_first() else {
        ctx.out(&(help_text() + "\n"));
        return Ok(EXIT_USAGE);
    };
    if matches!(name.as_str(), "help" | "--help" | "-h") {
        ctx.out(&(help_text() + "\n"));
        return Ok(EXIT_OK);
    }
    if matches!(name.as_str(), "--version" | "-v" | "version") {
        ctx.out(&(version_line() + "\n"));
        return Ok(EXIT_OK);
    }
    let cmd = COMMANDS
        .iter()
        .find(|c| c.name == name)
        .ok_or_else(|| usage(format!("Unknown command \"{name}\". Run `folio --help`.")))?;
    if rest.iter().any(|a| a == "--help" || a == "-h") {
        ctx.out(&format!("{}\n", cmd.usage));
        return Ok(EXIT_OK);
    }
    let args = match cmd.guest {
        Guest::No => rest.to_vec(),
        g => split_share_flag(rest, g == Guest::FlagOrBare)?,
    };
    (cmd.run)(&args, ctx)?;
    Ok(EXIT_OK)
}

fn report(e: &CliError, ctx: &mut Ctx, json: bool) -> i32 {
    if json {
        let mut err = serde_json::Map::new();
        err.insert("code".into(), json!(e.code));
        err.insert("message".into(), json!(e.message));
        if let Some(d) = &e.details {
            err.insert("details".into(), d.clone());
        }
        ctx.err(&(json!({ "error": err }).to_string() + "\n"));
    } else {
        ctx.err(&format!("folio: {}: {}\n", e.code, e.message));
    }
    if e.exit == 0 { EXIT_SERVER } else { e.exit }
}
