import { resolve } from 'node:path';
import { bool, list, parse, str } from '../args.ts';
import { bundledSkillFiles } from '../bundled.ts';
import { cacheDir, type Ctx } from '../context.ts';
import { usage } from '../errors.ts';
import { emit } from '../output.ts';
import {
  getSkill,
  installStub,
  listSkills,
  materialize,
  renderSkill,
  type SkillFiles,
} from '../skills.ts';
import { VERSION } from '../version.ts';

export async function skillsCmd(argv: string[], ctx: Ctx, files: SkillFiles = bundledSkillFiles()) {
  const [sub, ...rest] = argv;
  switch (sub) {
    case 'list': {
      parse(rest, {}, { max: 0 });
      const skills = listSkills(files);
      emit(
        ctx,
        { skills },
        skills.map((s) => `${s.name}  ${s.description}`),
      );
      return;
    }
    case 'get': {
      const p = parse(
        rest,
        { ref: { type: 'string', multiple: true }, full: { type: 'boolean' } },
        { min: 1, max: 1 },
      );
      const out = getSkill(files, p.positionals[0]!, {
        refs: list(p.values.ref),
        full: bool(p.values.full),
      });
      emit(ctx, out, renderSkill(out));
      return;
    }
    case 'path': {
      const p = parse(rest, {}, { max: 1 });
      const root = resolve(cacheDir(ctx.env, ctx.platform), 'skills', VERSION);
      await materialize(files, root);
      const path = p.positionals[0] ? resolve(root, p.positionals[0]) : root;
      emit(ctx, { path }, path);
      return;
    }
    case 'install': {
      const p = parse(rest, { dir: { type: 'string' }, force: { type: 'boolean' } }, { max: 0 });
      const dir = resolve(ctx.cwd, str(p.values.dir) ?? '.claude/skills/folio');
      const path = await installStub(dir, bool(p.values.force));
      emit(ctx, { path }, `Wrote ${path}`);
      return;
    }
    default:
      throw usage(
        'Usage: folio skills list | get <name> [--ref <r>]… [--full] | path [name] | install [--dir <d>]',
      );
  }
}
