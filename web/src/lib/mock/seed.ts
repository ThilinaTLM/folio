import { kindOf } from '#lib/kinds.ts';
import * as c from './content.ts';
import type {
  ApiToken, Comment, FileItem, Folder, FolderColor, FormResponse, Invite, Revision, Share, User,
} from './types.ts';

const H = 3600_000;
const now = Date.now();
/** ISO timestamp `h` hours ago. */
const ago = (h: number) => new Date(now - h * H).toISOString();

export const ME = 'u_thanh';
export const ROOT = 'd_root';

export const users: User[] = [
  { id: ME, email: 'thanh@example.com', name: 'Thanh Le', kind: 'person', role: 'admin', rootFolderId: ROOT, lastActiveAt: ago(0.2), createdAt: ago(24 * 200) },
  { id: 'u_maya', email: 'maya@example.com', name: 'Maya Ortiz', kind: 'person', role: 'member', rootFolderId: ROOT, lastActiveAt: ago(3), createdAt: ago(24 * 120) },
  { id: 'u_jonas', email: 'jonas@example.com', name: 'Jonas Weber', kind: 'person', role: 'member', rootFolderId: ROOT, lastActiveAt: ago(26), createdAt: ago(24 * 90) },
  { id: 'u_claude', email: 'claude-agent@agents.local', name: 'claude-agent', kind: 'agent', role: 'member', rootFolderId: ROOT, lastActiveAt: ago(1.5), createdAt: ago(24 * 60) },
  { id: 'u_report', email: 'report-bot@agents.local', name: 'report-bot', kind: 'agent', role: 'member', rootFolderId: ROOT, lastActiveAt: ago(3), createdAt: ago(24 * 40) },
];

// ---- folders and files ------------------------------------------------------------------

export const folders: Folder[] = [];
export const files: FileItem[] = [];
export const contents: Record<string, string> = {};

let seq = 0;
const fid = () => `d_${String(++seq).padStart(4, '0')}`;
const xid = () => `f_${String(++seq).padStart(4, '0')}`;

interface FolderOpts {
  color?: FolderColor; icon?: string; description?: string; pinned?: boolean; by?: string; at?: number;
  deleted?: { at: number; batch: string };
}

function folder(name: string, parentId: string | null, o: FolderOpts = {}): string {
  const id = name === '' ? ROOT : fid();
  folders.push({
    id, type: 'folder', ownerId: ME, parentId, name, description: o.description, color: o.color, icon: o.icon,
    pinnedAt: o.pinned ? ago(48) : undefined, createdAt: ago(24 * 60), updatedAt: ago(o.at ?? 24 * 3),
    updatedBy: o.by ?? ME, deletedAt: o.deleted ? ago(o.deleted.at) : undefined, trashBatchId: o.deleted?.batch,
  });
  return id;
}

interface FileOpts {
  at?: number; by?: string; size?: number; content?: string; version?: number; pinned?: boolean;
  description?: string; state?: 'open' | 'closed'; deleted?: { at: number; batch: string };
}

const contentTypes: Record<string, string> = {
  markdown: 'text/markdown', excalidraw: 'application/json', drawio: 'application/xml',
  sheet: 'text/csv', form: 'application/yaml', html: 'text/html',
};

function file(name: string, folderId: string, o: FileOpts = {}): string {
  const id = xid();
  const kind = kindOf(name);
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const ct = contentTypes[kind] ?? ({ png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf', txt: 'text/plain' }[ext] ?? 'application/octet-stream');
  if (o.content !== undefined) contents[id] = o.content;
  files.push({
    id, type: 'file', ownerId: ME, folderId, name, kind, version: o.version ?? 1,
    size: o.size ?? new TextEncoder().encode(o.content ?? '').length, contentType: ct, description: o.description,
    state: o.state, pinnedAt: o.pinned ? ago(30) : undefined, createdAt: ago(24 * 30), updatedAt: ago(o.at ?? 24 * 5),
    updatedBy: o.by ?? ME, deletedAt: o.deleted ? ago(o.deleted.at) : undefined, trashBatchId: o.deleted?.batch,
  });
  return id;
}

const root = folder('', null, { description: 'All your files' });
file('README.md', root, { content: c.rootReadme, at: 24 * 40 });
file('handbook.md', root, { content: c.handbook, at: 24 * 9, by: 'u_maya' });

const projects = folder('projects', root, { color: 'blue', icon: '🗂️', description: 'One folder per engagement', at: 6 });
file('README.md', projects, { content: c.projectsReadme, at: 24 * 20 });

const acme = folder('acme', projects, {
  color: 'pink', icon: '💼', pinned: true, by: 'u_claude', at: 1.5,
  description: 'Everything for the Acme engagement: reviews, diagrams and the onboarding form.',
});
file('README.md', acme, { content: c.acmeReadme, at: 24 * 4, by: 'u_maya' });
export const q3 = file('q3-review.md', acme, { content: c.q3Review, version: 5, at: 1.5, by: 'u_claude', pinned: true, description: 'Quarterly review for Acme' });
export const arch = file('architecture.excalidraw', acme, { size: 48_210, version: 3, at: 5, by: 'u_jonas' });
file('pipeline.drawio', acme, { size: 12_880, version: 2, at: 26, by: 'u_claude' });
export const budget = file('budget.csv', acme, { content: c.budgetCsv, version: 4, at: 3, by: 'u_report' });
export const offsite = file('offsite.form.yaml', acme, { content: c.offsiteForm, state: 'open', version: 3, at: 24 * 2, by: 'u_maya', description: 'Collects trip preferences' });
export const report = file('report.html', acme, { content: c.reportHtml, at: 52, by: 'u_report' });
file('brand-guidelines.pdf', acme, { size: 2_480_000, at: 24 * 12, by: 'u_maya' });
const images = folder('images', acme, { color: 'teal', at: 24 * 6 });
file('team-photo.jpg', images, { size: 3_120_000, at: 24 * 6 });
file('wireframe.png', images, { size: 412_000, at: 24 * 8, by: 'u_jonas' });
file('logo.png', images, { size: 18_400, at: 24 * 30 });

const tools = folder('internal-tools', projects, { color: 'orange', icon: '🛠️', description: 'Roadmap and runbooks for the tools we maintain' });
file('roadmap.md', tools, { content: c.roadmap, at: 24 * 6, by: 'u_jonas', version: 3 });
file('deploy-checklist.md', tools, { content: c.deployChecklist, at: 30, by: 'u_jonas' });
const web = folder('website', projects, { color: 'green', description: 'Marketing site relaunch' });
file('launch-plan.md', web, { content: c.launchPlan, at: 2, by: 'u_maya' });
file('sitemap.drawio', web, { content: c.sitemapDrawio, at: 24 * 7, by: 'u_maya' });

export const research = folder('research', root, { color: 'purple', icon: '🔬', pinned: true, description: 'Interviews, papers and synthesis', at: 24 });
file('README.md', research, { content: c.researchReadme, at: 24 * 15 });
file('competitive-analysis.md', research, { content: c.competitive, at: 24, by: 'u_claude', version: 2 });
const interviews = folder('interviews', research, { color: 'yellow' });
file('interview-01.md', interviews, { content: c.interview1, at: 24 * 14, by: 'u_maya' });
file('interview-02.md', interviews, { content: c.interview2, at: 24 * 13, by: 'u_maya' });
file('synthesis.excalidraw', interviews, { size: 31_900, at: 24 * 10, by: 'u_maya' });
const papers = folder('papers', research, { color: 'gray' });
file('llm-agents-survey.pdf', papers, { size: 5_900_000, at: 24 * 40 });
file('benchmarks.csv', papers, { content: c.benchmarksCsv, at: 24 * 33 });

const personal = folder('personal', root, { color: 'gray', description: 'Only for me' });
file('todo.md', personal, { content: c.todo, at: 4 });
file('ideas.md', personal, { content: c.ideas, at: 24 * 21 });
file('avatar.png', personal, { size: 88_000, at: 24 * 90 });

const logs = folder('agent-logs', root, { color: 'teal', icon: '🤖', description: 'Output from scheduled agent runs', by: 'u_report', at: 8 });
file('2026-11-27-run.md', logs, { content: c.agentRun, at: 8, by: 'u_report' });
file('daily-summary.md', logs, { content: c.dailySummary, at: 8, by: 'u_claude' });
file('metrics.csv', logs, { content: c.metricsCsv, at: 8, by: 'u_report' });

// Trash: one lone file, one lone image, and a folder trashed together with its contents.
file('old-draft.md', root, { content: '# Old draft\n', deleted: { at: 24 * 2, batch: 'b_1' } });
file('logo-v1.png', images, { size: 22_000, deleted: { at: 24 * 5, batch: 'b_2' } });
const scratch = folder('scratch', projects, { color: 'red', deleted: { at: 3, batch: 'b_3' } });
file('notes.txt', scratch, { content: 'tmp', deleted: { at: 3, batch: 'b_3' } });
file('export.csv', scratch, { content: 'a,b\n1,2\n', deleted: { at: 3, batch: 'b_3' } });

// ---- revisions, shares, comments, responses, tokens, invites --------------------------------

export const revisions: Revision[] = [
  { fileId: q3, version: 5, size: 1_980, authorId: 'u_claude', message: 'Update Q3 numbers from the pipeline export', createdAt: ago(1.5) },
  { fileId: q3, version: 4, size: 1_910, authorId: 'u_maya', message: 'Tighten the highlights', createdAt: ago(30) },
  { fileId: q3, version: 3, size: 1_820, authorId: 'u_claude', message: 'Add results table', createdAt: ago(24 * 4) },
  { fileId: q3, version: 2, size: 1_100, authorId: ME, message: 'Add pipeline diagram', createdAt: ago(24 * 9) },
  { fileId: q3, version: 1, size: 640, authorId: 'u_claude', message: 'First draft', createdAt: ago(24 * 12) },
  { fileId: budget, version: 4, size: 1_480, authorId: 'u_report', message: 'Nightly export', createdAt: ago(3) },
  { fileId: budget, version: 3, size: 1_450, authorId: 'u_report', message: 'Nightly export', createdAt: ago(27) },
];

export const shares: Share[] = [
  { id: 's_1', tokenPrefix: 'fols_8Kd2', token: 'fols_8Kd2Lm4Rt9Vx', targetType: 'folder', targetId: acme, permission: 'comment', label: 'Acme client review', expiresAt: ago(-24 * 14), createdBy: ME, createdAt: ago(24 * 6), lastUsedAt: ago(5) },
  { id: 's_2', tokenPrefix: 'fols_Qw71', token: 'fols_Qw71Zc3Hb8Np', targetType: 'file', targetId: q3, permission: 'comment', label: 'For the board', expiresAt: ago(-20), createdBy: 'u_maya', createdAt: ago(24 * 3), lastUsedAt: ago(26) },
  { id: 's_3', tokenPrefix: 'fols_f0Zx', token: 'fols_f0ZxJk6Wd2Qa', targetType: 'file', targetId: offsite, permission: 'view', label: 'Team link', createdBy: ME, createdAt: ago(24 * 2), lastUsedAt: ago(8) },
  { id: 's_4', tokenPrefix: 'fols_n3Pa', token: 'fols_n3PaYu5Be1Ts', targetType: 'file', targetId: report, permission: 'view', createdBy: 'u_report', createdAt: ago(24 * 20), revokedAt: ago(24 * 10) },
  { id: 's_5', tokenPrefix: 'fols_Rs42', token: 'fols_Rs42Gn7Xf0Cm', targetType: 'folder', targetId: research, permission: 'view', label: 'Research readout', expiresAt: ago(-24 * 25), createdBy: ME, createdAt: ago(24 * 9) },
  { id: 's_6', tokenPrefix: 'fols_Ex09', token: 'fols_Ex09Pv3Lq8Hz', targetType: 'file', targetId: budget, permission: 'view', label: 'Q3 budget (old)', expiresAt: ago(24 * 3), createdBy: ME, createdAt: ago(24 * 17) },
  { id: 's_7', tokenPrefix: 'fols_Ar77', token: 'fols_Ar77Tk2Mw5Dj', targetType: 'file', targetId: arch, permission: 'edit', label: 'Whiteboard session', expiresAt: ago(-6), createdBy: 'u_jonas', createdAt: ago(24) },
];

export const comments: Comment[] = [
  { id: 'c_1', fileId: q3, authorId: 'u_maya', authorName: 'Maya Ortiz', body: 'Is the **+15%** for Growth one-off? Looks like the Q2 campaign spilled over.', anchor: { type: 'lines', start: 16, end: 16, quote: '| Growth | $310k | $355k | +15% |' }, fileVersion: 5, createdAt: ago(20) },
  { id: 'c_2', fileId: q3, parentId: 'c_1', authorId: 'u_claude', authorName: 'claude-agent', body: 'Partly. $22k of it is campaign spend booked in September for an October launch. I can split it out in the next run.', fileVersion: 5, createdAt: ago(19.5) },
  { id: 'c_3', fileId: q3, parentId: 'c_1', authorId: ME, authorName: 'Thanh Le', body: 'Yes please, split it out.', fileVersion: 5, createdAt: ago(18) },
  { id: 'c_4', fileId: q3, authorId: ME, authorName: 'Thanh Le', body: 'Can we cite the source for the SLA claim?', anchor: { type: 'lines', start: 9, end: 9, quote: 'Two incidents, both resolved inside the SLA.' }, fileVersion: 4, resolvedAt: ago(10), createdAt: ago(40) },
  { id: 'c_5', fileId: q3, parentId: 'c_4', authorId: 'u_claude', authorName: 'claude-agent', body: 'Added a link to the incident log in v5.', fileVersion: 5, createdAt: ago(11) },
  { id: 'c_6', fileId: budget, authorId: 'u_jonas', authorName: 'Jonas Weber', body: 'These three rows look duplicated.', anchor: { type: 'cells', range: 'B3:E5' }, fileVersion: 3, createdAt: ago(30) },
  { id: 'c_7', fileId: arch, authorId: 'u_maya', authorName: 'Maya Ortiz', body: 'Should the queue sit before the validator?', anchor: { type: 'element', id: 'queue-1' }, fileVersion: 3, createdAt: ago(60) },
];

// --- forms ---
// ~26 deterministic responses across form versions 1-3 (v1 had 5 questions, v2 added email + venue, v3 the rest).
const people = [
  'Priya N.', 'Marcus W.', 'Elif K.', 'Sam T.', 'Noor A.', 'Diego R.', 'Hana S.', 'Lukas B.', 'Amara O.', 'Tomás G.', 'Ines F.', 'Kofi M.', 'Yuki H.',
  'Olivia P.', 'Rahul D.', 'Mei L.', 'Jonas W.', 'Sofia C.', 'Ben A.', 'Chloe V.', 'Omar H.', 'Greta J.', 'Ravi K.', 'Nadia Z.', 'Felix E.', 'Zoe Q.',
];
const dateChoices = ['Mar 4-6', 'Mar 11-13', 'apr_1_3'];
const venues = ['Mountains', 'Beach', 'City'];
const dietSets: string[][] = [['Vegetarian'], ['None'], ['Vegan', 'Gluten-free'], ['None'], ['Vegetarian'], ['None'], ['Gluten-free'], ['None'], ['Vegan']];
const ideaTexts = [
  '', 'Hiking and a long dinner.', 'A cooking class, everyone cooks one course.', '', 'Board games night!', 'Kayaking if the weather holds.',
  'Keep one afternoon free for walking.', '', 'Karaoke. Please. Karaoke.', 'Visit a local brewery.', 'Quiet morning yoga for anyone who wants it.',
];
let lcg = 7;
const rnd = (n: number) => ((lcg = (lcg * 1103515245 + 12345) % 2147483648), Math.floor(lcg / 65536) % n);
export const formResponses: FormResponse[] = people.map((name, i) => {
  const formVersion = i >= 18 ? 3 : i >= 9 ? 2 : 1;
  const answers: FormResponse['answers'] = {
    name,
    dates: i === 11 ? 'Late April, any weekend' : dateChoices[rnd(3)],
    diet: i === 14 ? ['Vegetarian', 'Nut allergy'] : dietSets[i % dietSets.length],
    budget: 200 + rnd(12) * 50,
    ideas: ideaTexts[i % ideaTexts.length],
  };
  if (formVersion >= 2) {
    answers.email = `${name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}@example.com`;
    answers.venue = venues[rnd(3)];
  }
  if (formVersion >= 3) {
    answers.available_from = `2027-0${2 + rnd(2)}-${String(1 + rnd(27)).padStart(2, '0')}`;
    answers.guest = rnd(3) === 0;
    answers.excitement = 3 + rnd(8);
    answers.last_year = 2 + rnd(4);
  }
  return { id: `r_${i + 1}`, fileId: offsite, formVersion, shareId: 's_3', submittedAt: ago(5 + i * 11 + rnd(6)), answers };
});
// --- end forms ---

export const apiTokens: ApiToken[] = [
  { id: 't_1', userId: ME, name: 'claude-agent (laptop)', prefix: 'fol_3kQ9', lastUsedAt: ago(1.5), createdAt: ago(24 * 60) },
  { id: 't_2', userId: ME, name: 'report-bot (CI)', prefix: 'fol_Zt71', lastUsedAt: ago(3), expiresAt: ago(-24 * 90), createdAt: ago(24 * 40) },
  { id: 't_3', userId: ME, name: 'old script', prefix: 'fol_a0Lm', createdAt: ago(24 * 150) },
];

export const invites: Invite[] = [
  { id: 'i_1', email: 'elif@example.com', note: 'Design lead', createdBy: ME, expiresAt: ago(-24 * 5) },
  { id: 'i_2', email: 'sam@example.com', createdBy: ME, expiresAt: ago(-24 * 2), acceptedAt: ago(24) },
];

export const storageQuota = 10 * 1024 ** 3;
/** Pretend the account already holds this much beyond the mock files. */
export const storageBase = 2.1 * 1024 ** 3;
