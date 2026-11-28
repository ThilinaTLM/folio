// Dev seed: fills the local API with a realistic sample tree (one file of every kind, an HTML bundle, media).
//   pnpm seed                      (the Worker must be running: pnpm dev)
//   FOLIO_URL=http://localhost:8787 FOLIO_EMAIL=… FOLIO_PASSWORD=… pnpm seed
// Idempotent: anything that already exists (by path) is left alone.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = process.env.FOLIO_URL ?? 'http://localhost:8787';
const EMAIL = process.env.FOLIO_EMAIL ?? 'admin@folio.local';
const PASSWORD = process.env.FOLIO_PASSWORD ?? 'folio-dev-password';
const here = (f) => new URL(`./seed/${f}`, import.meta.url);

let cookie = '';
async function api(path, { method = 'GET', json, body, headers = {}, query } = {}) {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  const h = { 'X-Folio-Client': 'seed', cookie, ...headers };
  if (json !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers: h,
    body: json !== undefined ? JSON.stringify(json) : body,
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

const me = await api('/api/auth/login', {
  method: 'POST',
  json: { email: EMAIL, password: PASSWORD },
});
let tree = await api('/api/tree');
const refresh = async () => (tree = await api('/api/tree'));
const child = (parent, name) =>
  [
    ...tree.folders.filter((f) => f.parent_id === parent),
    ...tree.files.filter((f) => f.folder_id === parent),
  ].find((c) => c.name === name);

async function folder(path, meta = {}) {
  let parent = me.user.root_folder_id;
  let cur;
  for (const name of path.split('/')) {
    cur = child(parent, name);
    if (!cur) {
      cur = await api('/api/folders', { method: 'POST', json: { parent_id: parent, name } });
      tree.folders.push(cur);
    }
    parent = cur.id;
  }
  if (Object.keys(meta).length)
    await api(`/api/folders/${cur.id}`, { method: 'PATCH', json: meta });
  return cur.id;
}

const types = {
  md: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  excalidraw: 'application/json',
  drawio: 'application/vnd.jgraph.mxfile',
  png: 'image/png',
  mp4: 'video/mp4',
  pdf: 'application/pdf',
};
async function file(dir, name, content, meta = {}) {
  const folderId = dir ? await folder(dir) : me.user.root_folder_id;
  let f = child(folderId, name);
  if (!f) {
    const ext = name.split('.').pop();
    f = await api('/api/files', {
      method: 'POST',
      query: { folder_id: folderId, name },
      headers: { 'Content-Type': types[ext] ?? 'application/octet-stream' },
      body: content,
    });
    tree.files.push(f);
    console.log('  +', `${dir ? dir + '/' : ''}${name}`);
  }
  if (Object.keys(meta).length) await api(`/api/files/${f.id}`, { method: 'PATCH', json: meta });
  return f;
}

// ---- content ----------------------------------------------------------------------------------

const README = `# Folio sample files

Welcome. This tree was made by \`pnpm seed\`: one file of every kind, so every viewer has something to show.

- **projects/acme**: a Markdown review (Mermaid, KaTeX, code), a sheet, an Excalidraw board and a draw.io diagram
- **site**: an HTML bundle (index.html with its own CSS and JS)
- **media**: an image, a PDF and a video

> Press \`/\` to search names and descriptions, \`n\` for a new folder, \`u\` to upload.
`;

const REVIEW = `# Q3 review

Revenue grew **18%** quarter over quarter; churn fell below the target.

## Pipeline

\`\`\`mermaid
flowchart LR
  Lead --> Qualified --> Proposal --> Won
  Proposal --> Lost
\`\`\`

## Growth model

Compound growth over $n$ quarters with rate $r$:

$$ V_n = V_0 (1 + r)^n $$

Inline math works too: $e^{i\\pi} + 1 = 0$.

## Code

\`\`\`ts
export function growth(v0: number, r: number, n: number) {
  return v0 * (1 + r) ** n;
}
\`\`\`

| Region | Q2 | Q3 |
|---|---:|---:|
| EMEA | 1.2M | 1.4M |
| AMER | 2.0M | 2.4M |

- [x] Close the books
- [ ] Share with the board
`;

const SHEET = `Region,Q2,Q3,Change
EMEA,1200,1420,=C2/B2-1
AMER,2010,2390,
APAC,860,1010,
Total,4070,4820,
`;

let seq = 0;
const base = (type, x, y, w, h, extra = {}) => ({
  id: `seed-${++seq}`,
  type,
  x,
  y,
  width: w,
  height: h,
  angle: 0,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  seed: 1000 + seq,
  version: 1,
  versionNonce: 2000 + seq,
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
  ...extra,
});
const text = (x, y, t, size = 20) =>
  base('text', x, y, t.length * size * 0.6, size * 1.25, {
    text: t,
    fontSize: size,
    fontFamily: 1,
    textAlign: 'left',
    verticalAlign: 'top',
    baseline: size,
    containerId: null,
    originalText: t,
    lineHeight: 1.25,
    autoResize: true,
  });
const arrow = (x, y, dx, dy) =>
  base('arrow', x, y, Math.abs(dx), Math.abs(dy), {
    points: [
      [0, 0],
      [dx, dy],
    ],
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: 'arrow',
    roundness: { type: 2 },
  });
const EXCALIDRAW =
  JSON.stringify(
    {
      type: 'excalidraw',
      version: 2,
      source: 'folio-seed',
      elements: [
        base('rectangle', 80, 100, 180, 80, { backgroundColor: '#a5d8ff', roundness: { type: 3 } }),
        text(120, 128, 'Browser'),
        base('rectangle', 380, 100, 180, 80, {
          backgroundColor: '#b2f2bb',
          roundness: { type: 3 },
        }),
        text(425, 128, 'Worker'),
        base('ellipse', 380, 280, 180, 90, { backgroundColor: '#ffec99' }),
        text(445, 310, 'D1'),
        base('ellipse', 640, 280, 180, 90, { backgroundColor: '#ffc9c9' }),
        text(715, 310, 'R2'),
        arrow(260, 140, 120, 0),
        arrow(470, 180, 0, 100),
        arrow(560, 160, 150, 120),
        text(80, 40, 'Folio architecture', 28),
      ],
      appState: { viewBackgroundColor: '#ffffff', gridSize: null },
      files: {},
    },
    null,
    2,
  ) + '\n';

const DRAWIO = `<mxfile host="folio" version="24.0.0"><diagram id="net" name="Network"><mxGraphModel dx="800" dy="600" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="Client" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="80" y="80" width="120" height="60" as="geometry"/></mxCell><mxCell id="b" value="Edge (Worker)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1"><mxGeometry x="320" y="80" width="140" height="60" as="geometry"/></mxCell><mxCell id="c" value="D1" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=15;fillColor=#fff2cc;strokeColor=#d6b656;" vertex="1" parent="1"><mxGeometry x="270" y="240" width="60" height="80" as="geometry"/></mxCell><mxCell id="d" value="R2" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=15;fillColor=#f8cecc;strokeColor=#b85450;" vertex="1" parent="1"><mxGeometry x="450" y="240" width="60" height="80" as="geometry"/></mxCell><mxCell id="e1" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e2" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;" edge="1" parent="1" source="b" target="c"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e3" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;" edge="1" parent="1" source="b" target="d"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>\n`;

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Standup</title><style>body{font:16px system-ui;margin:2rem;color:#222}button{padding:.4rem .8rem}</style></head>
<body><h1>Standup notes</h1><p>A single-file HTML page, run in a sandbox.</p><button id="b">Clicked 0 times</button>
<script>let n=0;b.onclick=()=>{b.textContent='Clicked '+(++n)+' times'}</script></body></html>
`;
const SITE = {
  'index.html': [
    'text/html',
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Acme site</title><link rel="stylesheet" href="css/style.css"></head><body><main><h1>Acme</h1><p>An HTML bundle: index.html with its own CSS and JS.</p><button id="go">Say hi</button><p id="out"></p><img src="logo.svg" alt="" width="64"></main><script src="js/app.js"></script></body></html>`,
  ],
  'css/style.css': [
    'text/css',
    `body{font:16px system-ui;background:#f6f4ff;color:#241f3a;margin:0}main{max-width:36rem;margin:3rem auto;padding:0 1rem}button{padding:.5rem 1rem;border:0;border-radius:8px;background:#6d5dfc;color:#fff}`,
  ],
  'js/app.js': [
    'text/javascript',
    `document.getElementById('go').onclick=()=>{document.getElementById('out').textContent='Hello from a bundle ('+location.pathname.split('/').pop()+')'}`,
  ],
  'logo.svg': [
    'image/svg+xml',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#6d5dfc"/><path d="M18 44V20h28v6H26v4h16v6H26v8z" fill="#fff"/></svg>`,
  ],
};

async function bundle(dir, name, assets) {
  const folderId = await folder(dir);
  if (child(folderId, name)) return;
  const entries = Object.entries(assets).map(([path, [ct, text]]) => {
    const buf = Buffer.from(text);
    return { path, ct, buf, sha: createHash('sha256').update(buf).digest('hex') };
  });
  const f = await api('/api/files', {
    method: 'POST',
    query: { folder_id: folderId, name },
    headers: { 'Content-Type': 'text/html' },
    body: entries.find((e) => e.path === 'index.html').buf,
  });
  const { missing } = await api(`/api/files/${f.id}/assets/missing`, {
    method: 'POST',
    json: { hashes: entries.map((e) => e.sha) },
  });
  for (const e of entries.filter((x) => missing.includes(x.sha)))
    await api(`/api/files/${f.id}/assets/${e.sha}`, {
      method: 'PUT',
      headers: { 'Content-Type': e.ct },
      body: e.buf,
    });
  await api(`/api/files/${f.id}/bundle`, {
    method: 'PUT',
    json: Object.fromEntries(
      entries.map((e) => [e.path, { sha256: e.sha, size: e.buf.length, content_type: e.ct }]),
    ),
  });
  console.log('  +', `${dir}/${name} (bundle, ${entries.length} assets)`);
}

// ---- tree -------------------------------------------------------------------------------------

console.log(`Seeding ${BASE} as ${EMAIL}`);
await file('', 'README.md', README, { pinned: true });
await folder('projects', {
  color: 'blue',
  icon: '💼',
  description: 'Client work and internal tools',
});
await folder('projects/acme', {
  color: 'pink',
  icon: '🏢',
  description: 'Acme Corp engagement: reviews, plans and diagrams',
});
await file('projects/acme', 'q3-review.md', REVIEW, {
  description: 'Quarterly review with a Mermaid pipeline and growth formula',
  pinned: true,
});
await file('projects/acme', 'revenue.csv', SHEET);
await file('projects/acme', 'architecture.excalidraw', EXCALIDRAW);
await file('projects/acme', 'network.drawio', DRAWIO);
await file(
  'projects/acme',
  'README.md',
  '# Acme\n\nEverything for the Acme engagement lives here.\n',
);
await folder('projects/internal-tools', {
  color: 'orange',
  icon: '🛠️',
  description: 'Scripts and runbooks',
});
await file(
  'projects/internal-tools',
  'runbook.md',
  '# Runbook\n\n1. Check the dashboards\n2. Page the on-call\n',
);
await folder('research', {
  color: 'purple',
  icon: '🔬',
  description: 'Reading notes and experiments',
});
await file(
  'research',
  'reading-list.md',
  '# Reading list\n\n- *Designing Data-Intensive Applications*\n- *The Mythical Man-Month*\n',
);
await file('research', 'standup.html', PAGE);
await bundle('site', 'acme-site.html', SITE);
await folder('media', { color: 'green', icon: '🎞️', description: 'An image, a PDF and a video' });
await file('media', 'photo.png', readFileSync(here('photo.png')));
await file('media', 'doc.pdf', readFileSync(here('doc.pdf')));
await file('media', 'clip.mp4', readFileSync(here('clip.mp4')));
await folder('personal', { color: 'gray' });
await refresh();
console.log(
  `Done: ${tree.folders.length} folders, ${tree.files.length} files (tree rev ${tree.rev}).`,
);
