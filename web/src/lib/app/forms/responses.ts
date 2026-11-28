/**
 * Response helpers for the responses screen: columns, summaries, CSV / JSON / JSONL export and
 * the browser download. Pure functions over `FormResponse` + `FormDef`.
 */
import type { FormResponse } from '#lib/mock/index.ts';
import { answerText, hasOptions, type AnswerValue, type FormDef, type FormQuestion } from './schema.ts';

export type Format = 'csv' | 'json' | 'jsonl';

/** A column of the table: a question of the current definition, or a key from older versions. */
export interface Column {
  id: string;
  label: string;
  question?: FormQuestion;
}

/** Current questions first, then answer keys that only older versions had. */
export function columnsFor(def: FormDef, responses: FormResponse[]): Column[] {
  const cols: Column[] = def.questions.map((q) => ({ id: q.id, label: q.label, question: q }));
  const known = new Set(cols.map((c) => c.id));
  for (const r of responses)
    for (const k of Object.keys(r.answers))
      if (!known.has(k)) {
        known.add(k);
        cols.push({ id: k, label: k });
      }
  return cols;
}

const csvCell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function exportText(format: Format, def: FormDef, responses: FormResponse[]): string {
  const cols = columnsFor(def, responses);
  if (format === 'csv') {
    const head = ['response_id', 'submitted_at', 'form_version', ...cols.map((c) => c.id)];
    const rows = responses.map((r) => [
      r.id,
      r.submittedAt,
      String(r.formVersion),
      // Raw option ids would be stable for agents, but labels are what people open a CSV for.
      ...cols.map((c) => answerText(c.question, r.answers[c.id])),
    ]);
    return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  const objs = responses.map((r) => ({ id: r.id, submitted_at: r.submittedAt, form_version: r.formVersion, answers: r.answers }));
  if (format === 'json') return JSON.stringify(objs, null, 2) + '\n';
  return objs.map((o) => JSON.stringify(o)).join('\n') + '\n';
}

const MIME: Record<Format, string> = { csv: 'text/csv', json: 'application/json', jsonl: 'application/x-ndjson' };

/** Generates the file client-side and triggers a browser download. */
export function downloadExport(format: Format, def: FormDef, responses: FormResponse[], basename: string): void {
  const blob = new Blob([exportText(format, def, responses)], { type: `${MIME[format]};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${basename}-responses.${format}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------------------------
// Summaries

export interface Tally {
  value: string;
  label: string;
  count: number;
}

export interface Summary {
  question: FormQuestion;
  answered: number;
  /** Choice questions, rating, scale, yes/no: counts per value. */
  tallies?: Tally[];
  /** Rating, scale, number. */
  average?: number;
  /** Text-like questions: newest first. */
  latest?: { text: string; at: string }[];
}

const scaleValues = (q: FormQuestion) =>
  q.type === 'rating'
    ? Array.from({ length: q.max ?? 5 }, (_, i) => i + 1)
    : Array.from({ length: (q.max ?? 10) - (q.min ?? 1) + 1 }, (_, i) => (q.min ?? 1) + i);

export function summarize(q: FormQuestion, responses: FormResponse[]): Summary {
  const vals = responses
    .map((r) => ({ v: r.answers[q.id] as AnswerValue | undefined, at: r.submittedAt }))
    .filter((x) => x.v !== undefined && x.v !== '' && !(Array.isArray(x.v) && !x.v.length));
  const s: Summary = { question: q, answered: vals.length };

  if (hasOptions(q.type)) {
    const counts = new Map<string, number>();
    for (const { v } of vals) for (const x of Array.isArray(v) ? v : [v as string]) counts.set(x, (counts.get(x) ?? 0) + 1);
    const known = (q.options ?? []).map((o) => ({ value: o.id, label: o.label, count: counts.get(o.id) ?? 0 }));
    const other = [...counts].filter(([k]) => !q.options?.some((o) => o.id === k));
    const otherCount = other.reduce((n, [, c]) => n + c, 0);
    s.tallies = otherCount ? [...known, { value: '__other__', label: 'Other', count: otherCount }] : known;
    if (otherCount) s.latest = vals.filter(({ v }) => (Array.isArray(v) ? v : [v]).some((x) => !q.options?.some((o) => o.id === x))).map(({ v, at }) => ({
      text: (Array.isArray(v) ? v : [v as string]).filter((x) => !q.options?.some((o) => o.id === x)).join('; '),
      at,
    }));
  } else if (q.type === 'rating' || q.type === 'scale') {
    const nums = vals.map((x) => Number(x.v));
    s.tallies = scaleValues(q).map((n) => ({ value: String(n), label: String(n), count: nums.filter((x) => x === n).length }));
    s.average = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : undefined;
  } else if (q.type === 'yes_no') {
    s.tallies = [true, false].map((b) => ({ value: String(b), label: b ? 'Yes' : 'No', count: vals.filter((x) => x.v === b).length }));
  } else if (q.type === 'number') {
    const nums = vals.map((x) => Number(x.v));
    s.average = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : undefined;
    s.latest = vals.map(({ v, at }) => ({ text: String(v), at }));
  } else {
    s.latest = vals.map(({ v, at }) => ({ text: answerText(q, v), at }));
  }
  if (s.latest) s.latest.sort((a, b) => b.at.localeCompare(a.at));
  return s;
}
