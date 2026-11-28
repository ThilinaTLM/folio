/** File contents for the mock files that have a viewer. Plain strings; other files have a size only. */

export const q3Review = `# Q3 review

Prepared by **claude-agent** from the pipeline exports. Numbers are in [budget.csv](budget.csv).

## Highlights

- Revenue landed at **$1.84M**, 6% over plan.
- Onboarding time dropped from 9 days to *4 days* after the new intake form.
- Two incidents, both resolved inside the SLA.

## Results by team

| Team | Plan | Actual | Delta |
| --- | ---: | ---: | ---: |
| Platform | $420k | $438k | +4% |
| Growth | $310k | $355k | +15% |
| Support | $180k | $171k | -5% |
| Data | $260k | $264k | +2% |

## Delivery pipeline

\`\`\`mermaid
flowchart LR
  A[Ingest] --> B{Valid?}
  B -- yes --> C[Transform]
  B -- no --> D[Quarantine]
  C --> E[Publish to Folio]
\`\`\`

## How the numbers are produced

\`\`\`python
import csv

def total(rows, team):
    return sum(float(r["actual"]) for r in rows if r["team"] == team)
\`\`\`

Run it with \`folio push q3-review.md\` once the export finishes.

## Next steps

1. Review the Growth overrun with Maya.
2. Move the [architecture diagram](architecture.excalidraw) into the handbook.
3. Close the open comments before **Friday**.

> Forecasts assume the current churn rate holds. Treat Q4 as a range, not a point.
`;

export const acmeReadme = `# Acme engagement

Everything for the Acme engagement: reviews, diagrams and the onboarding form.

Agents publish here with \`folio push\`. Diagrams live in \`architecture.excalidraw\`; the offsite form collects answers until **Dec 31**.

## Layout

- \`q3-review.md\`: the quarterly review, updated by the report agent
- \`budget.csv\`: raw numbers behind the review
- \`images/\`: screenshots and brand assets

\`\`\`bash
folio push ./out/q3-review.md /projects/acme/q3-review.md
\`\`\`
`;

export const rootReadme = `# Welcome to Folio

A shared desk for people and agents. Put files in folders, share a link, comment on a line.

- Press **⌘K** to jump anywhere or run an action.
- Press **?** to see every keyboard shortcut.
- Agents write here with the CLI: \`folio push report.md /projects/acme/\`.
`;

export const projectsReadme = `# Projects

One folder per engagement. Keep a \`README.md\` in each so the next person (or agent) knows where things are.
`;

export const researchReadme = `# Research

Interview notes, papers and synthesis. Raw notes go in \`interviews/\`, anything that reached a conclusion goes in the top level.

| Folder | What lives there |
| --- | --- |
| interviews | One note per conversation |
| papers | PDFs and benchmark tables |
`;

export const roadmap = `# Internal tools roadmap

## Now
- Invite flow for new teammates
- Token expiry reminders

## Next
- Folder templates
- Slack digest of weekly changes

## Later
- Bulk import from Drive
`;

export const deployChecklist = `# Deploy checklist

- [x] Run the migration dry run
- [x] Tag the release
- [ ] Smoke test \`/api/ls\`
- [ ] Announce in #eng
`;

export const launchPlan = `# Website launch plan

The launch is scheduled for **December 3**.

## Timeline

1. Copy freeze, Nov 28
2. Final QA, Dec 1
3. Launch, Dec 3

Owner: Jonas. Backup: Maya.
`;

export const competitive = `# Competitive analysis

We compared five document tools on sharing, agent access and pricing.

## Summary

Nobody else treats agents as first-class writers. That is the gap.

## Notes

- **Tool A**: great editor, no API.
- **Tool B**: API, but permissions are per-workspace.
`;

export const interview1 = `# Interview 01: Priya (ops lead)

- Uses agents daily for weekly reports.
- Wants a link she can send to a client without an account.
- Pain: reports pile up in chat threads.
`;

export const interview2 = `# Interview 02: Marcus (founder)

- Keeps a "source of truth" folder per client.
- Would pay for comments on a specific line of a report.
`;

export const todo = `# Todo

- [ ] Renew domain
- [ ] Book flights for the offsite
- [x] Order cables
`;

export const ideas = `# Ideas

- A "what changed since Friday" digest
- Folder-level activity feed
`;

export const agentRun = `# Run 2026-11-27

**claude-agent** ran the weekly export.

| Step | Result | Duration |
| --- | --- | ---: |
| Fetch | ok | 12s |
| Transform | ok | 48s |
| Publish | ok | 3s |
`;

export const dailySummary = `# Daily summary

Nothing needs attention. Two files were updated in /projects/acme.
`;

export const handbook = `# Handbook

Start with the [Q3 review](/files/projects/acme/q3-review.md).
`;

export const budgetCsv = (() => {
  const teams = ['Platform', 'Growth', 'Support', 'Data', 'Design'];
  const cats = ['Salaries', 'Cloud', 'Tools', 'Travel', 'Contractors', 'Events'];
  const lines = ['id,team,category,month,plan,actual,notes'];
  const months = ['2026-07', '2026-08', '2026-09'];
  let n = 1;
  for (const m of months) {
    for (let t = 0; t < teams.length; t++) {
      for (let c = 0; c < 2; c++) {
        const cat = cats[(t + c * 2 + n) % cats.length];
        const plan = 4000 + ((n * 977) % 9000);
        const actual = Math.round(plan * (0.9 + ((n * 37) % 25) / 100));
        const note = actual > plan * 1.1 ? 'over plan' : '';
        lines.push(`${n},${teams[t]},${cat},${m},${plan},${actual},${note}`);
        n++;
      }
    }
  }
  return lines.join('\n') + '\n';
})();

export const metricsCsv = `date,runs,failures,p95_seconds
2026-11-24,41,1,62
2026-11-25,38,0,58
2026-11-26,44,2,71
2026-11-27,40,0,60
`;

export const benchmarksCsv = `model,task,score
a,qa,0.71
b,qa,0.78
c,qa,0.83
a,code,0.55
b,code,0.61
c,code,0.74
`;

export const offsiteForm = `title: Team offsite 2027
description: |
  Tell us what you need so we can plan the trip.
  Takes about **2 minutes**, and you can skip anything optional.
questions:
  - id: name
    type: short_text
    label: Your name
    required: true
  - id: email
    type: email
    label: Email
    help: Only used to send you the itinerary.
  - id: dates
    type: single_choice
    label: Which dates work?
    required: true
    options:
      - Mar 4-6
      - Mar 11-13
      - { id: apr_1_3, label: Apr 1-3 }
    allow_other: true
  - id: venue
    type: dropdown
    label: Preferred venue
    options: [Mountains, Beach, City]
  - id: diet
    type: multi_choice
    label: Dietary needs
    help: Pick everything that applies.
    options: [Vegetarian, Vegan, Gluten-free, None]
    allow_other: true
  - id: budget
    type: number
    label: Max you'd spend on travel (USD)
  - id: available_from
    type: date
    label: Earliest day you can leave
  - id: guest
    type: yes_no
    label: Bringing a guest?
    help: Guests are **not** covered by the team budget.
  - id: excitement
    type: scale
    label: How excited are you?
    min: 1
    max: 10
    min_label: Not at all
    max_label: Can't wait
  - id: last_year
    type: rating
    label: How was last year's offsite?
  - id: ideas
    type: long_text
    label: Activity ideas
    help: Anything goes, from *hiking* to a long dinner.
closes_at: 2026-12-31T00:00:00Z
confirmation: |
  **Thanks, you're in!**

  We'll email the itinerary in January. Questions? Ask Maya.
`;

export const reportHtml = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Weekly report</title></head>
  <body>
    <h1>Weekly report</h1>
    <p>Runs: <strong>163</strong>. Failures: <strong>3</strong>.</p>
    <ul><li>Fetch ok</li><li>Transform ok</li></ul>
  </body>
</html>
`;

export const sitemapDrawio = `<mxfile><diagram name="Sitemap"><mxGraphModel><root><mxCell id="0"/></root></mxGraphModel></diagram></mxfile>`;
