use crate::ctx::Ctx;
use serde_json::Value;

/// Print `value` as JSON (with `--json`) or `lines` otherwise.
pub fn emit(ctx: &mut Ctx, value: &Value, lines: &[String]) {
    if ctx.json {
        let s = serde_json::to_string_pretty(value).unwrap_or_default();
        ctx.out(&(s + "\n"));
    } else {
        let t = lines.join("\n");
        if !t.is_empty() {
            ctx.out(&if t.ends_with('\n') { t } else { t + "\n" });
        }
    }
}

pub fn emit_line(ctx: &mut Ctx, value: &Value, line: impl Into<String>) {
    emit(ctx, value, &[line.into()]);
}

/// Progress or notes: stderr, so stdout stays clean for `cat` and `--json`.
pub fn note(ctx: &mut Ctx, line: &str) {
    ctx.err(&format!("{line}\n"));
}
