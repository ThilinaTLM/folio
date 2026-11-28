/**
 * Form definition: types, YAML parsing + validation (file-kinds.md#form-formyaml), serialising,
 * and per-answer validation. Pure TypeScript, no UI. The real server validates with Zod; this is
 * the hand-written front-end twin, so every error carries the YAML line it came from.
 */
import { LineCounter, Document, parseDocument, visit } from 'yaml';

export const QUESTION_TYPES = [
  'short_text',
  'long_text',
  'email',
  'number',
  'date',
  'single_choice',
  'multi_choice',
  'dropdown',
  'rating',
  'scale',
  'yes_no',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const TYPE_LABEL: Record<QuestionType, string> = {
  short_text: 'Short answer',
  long_text: 'Long answer',
  email: 'Email',
  number: 'Number',
  date: 'Date',
  single_choice: 'Single choice',
  multi_choice: 'Multiple choice',
  dropdown: 'Dropdown',
  rating: 'Rating (stars)',
  scale: 'Scale',
  yes_no: 'Yes / No',
};

export const hasOptions = (t: QuestionType) => t === 'single_choice' || t === 'multi_choice' || t === 'dropdown';
export const canAllowOther = (t: QuestionType) => t === 'single_choice' || t === 'multi_choice';

export interface FormOption {
  id: string;
  label: string;
}

export interface FormQuestion {
  id: string;
  type: QuestionType;
  label: string;
  /** Markdown. */
  help?: string;
  required?: boolean;
  options?: FormOption[];
  allow_other?: boolean;
  /** `scale` only (defaults 1..10). */
  min?: number;
  max?: number;
  /** `scale`: captions under the two ends. */
  min_label?: string;
  max_label?: string;
}

export interface FormDef {
  title: string;
  /** Markdown. */
  description?: string;
  questions: FormQuestion[];
  /** ISO date or date-time. */
  closes_at?: string;
  /** Markdown, shown after submitting. */
  confirmation?: string;
}

export type AnswerValue = string | string[] | number | boolean;
export type Answers = Record<string, AnswerValue>;

export interface FormIssue {
  message: string;
  /** Dotted path into the document, e.g. `questions.2.options`. */
  path: string;
  line?: number;
}

export type ParseResult = { def: FormDef; issues: [] } | { def: null; issues: FormIssue[] };

export const DEFAULT_SCALE = { min: 1, max: 10 };
export const RATING_MAX = 5;

const ID_RE = /^[a-z0-9_]+$/;
const TOP_KEYS = ['title', 'description', 'questions', 'closes_at', 'confirmation'];
const Q_KEYS = ['id', 'type', 'label', 'help', 'required', 'options', 'allow_other', 'min', 'max', 'min_label', 'max_label'];

/** `Your name` -> `your_name`, unique among `taken`. */
export function idFromLabel(label: string, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  const base =
    label
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32)
      .replace(/_+$/, '') || 'question';
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}_${n}`;
  return id;
}

export function emptyQuestion(type: QuestionType, taken: Iterable<string>): FormQuestion {
  const label = 'Untitled question';
  const q: FormQuestion = { id: idFromLabel(label, taken), type, label };
  if (hasOptions(type)) q.options = [{ id: 'Option 1', label: 'Option 1' }, { id: 'Option 2', label: 'Option 2' }];
  if (type === 'scale') Object.assign(q, DEFAULT_SCALE);
  return q;
}

// ---------------------------------------------------------------------------------------------
// Parse + validate

export function parseForm(text: string): ParseResult {
  const lc = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lc, prettyErrors: false });
  const issues: FormIssue[] = [];

  for (const e of doc.errors) {
    issues.push({ message: cleanYamlMessage(e.message), path: '', line: e.linePos?.[0]?.line ?? lc.linePos(e.pos[0]).line });
  }
  if (issues.length) return { def: null, issues };

  const lineOf = (path: (string | number)[]): number | undefined => {
    // Walk up to the nearest node that exists.
    for (let n = path.length; n >= 0; n--) {
      const node = doc.getIn(path.slice(0, n), true) as { range?: [number, number, number] } | undefined;
      if (node?.range) return lc.linePos(node.range[0]).line;
    }
    return undefined;
  };
  const err = (path: (string | number)[], message: string) =>
    issues.push({ message, path: path.join('.'), line: lineOf(path) });

  const raw = doc.toJS() as unknown;
  if (!isRecord(raw)) {
    err([], 'The form must be a YAML mapping with a title and questions.');
    return { def: null, issues };
  }

  for (const k of Object.keys(raw)) if (!TOP_KEYS.includes(k)) err([k], `Unknown key “${k}”. Allowed: ${TOP_KEYS.join(', ')}.`);

  const def: FormDef = { title: '', questions: [] };
  if (typeof raw.title !== 'string' || !raw.title.trim()) err(['title'], 'A title is required.');
  else def.title = raw.title;
  if (raw.description != null) {
    if (typeof raw.description !== 'string') err(['description'], 'The description must be text (Markdown).');
    else def.description = raw.description.trimEnd();
  }
  if (raw.confirmation != null) {
    if (typeof raw.confirmation !== 'string') err(['confirmation'], 'The confirmation must be text (Markdown).');
    else def.confirmation = raw.confirmation.trimEnd();
  }
  if (raw.closes_at != null) {
    const v = raw.closes_at instanceof Date ? raw.closes_at.toISOString() : raw.closes_at;
    if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) err(['closes_at'], 'closes_at must be a date, like 2026-12-31 or 2026-12-31T18:00:00Z.');
    else def.closes_at = v;
  }

  if (!Array.isArray(raw.questions)) err(['questions'], 'questions must be a list.');
  else {
    if (!raw.questions.length) err(['questions'], 'Add at least one question.');
    const ids = new Set<string>();
    raw.questions.forEach((rq: unknown, i: number) => {
      const p = ['questions', i];
      if (!isRecord(rq)) return err(p, 'Each question must be a mapping with id, type and label.');
      for (const k of Object.keys(rq)) if (!Q_KEYS.includes(k)) err([...p, k], `Unknown key “${k}” on a question.`);
      const q = {} as FormQuestion;
      if (typeof rq.id !== 'string' || !ID_RE.test(rq.id)) err([...p, 'id'], 'id must be lowercase letters, digits and underscores (a-z, 0-9, _).');
      else if (ids.has(rq.id)) err([...p, 'id'], `Duplicate id “${rq.id}”. Ids must be unique.`);
      else (ids.add(rq.id), (q.id = rq.id));
      if (!QUESTION_TYPES.includes(rq.type as QuestionType)) err([...p, 'type'], `type must be one of: ${QUESTION_TYPES.join(', ')}.`);
      else q.type = rq.type as QuestionType;
      if (typeof rq.label !== 'string' || !rq.label.trim()) err([...p, 'label'], 'A label is required.');
      else q.label = rq.label;
      if (rq.help != null) typeof rq.help === 'string' ? (q.help = rq.help.trimEnd()) : err([...p, 'help'], 'help must be text (Markdown).');
      if (rq.required != null) typeof rq.required === 'boolean' ? (q.required = rq.required) : err([...p, 'required'], 'required must be true or false.');

      if (q.type && hasOptions(q.type)) {
        if (!Array.isArray(rq.options) || !rq.options.length) err([...p, 'options'], `${q.type} needs a list of options.`);
        else {
          const oids = new Set<string>();
          q.options = [];
          rq.options.forEach((o: unknown, j: number) => {
            const op = [...p, 'options', j];
            let opt: FormOption | undefined;
            if (typeof o === 'string' || typeof o === 'number') opt = { id: String(o), label: String(o) };
            else if (isRecord(o) && (typeof o.id === 'string' || typeof o.id === 'number') && typeof o.label === 'string' && o.label.trim())
              opt = { id: String(o.id), label: o.label };
            if (!opt || !opt.id.trim()) return err(op, 'An option is a string, or { id, label }.');
            if (oids.has(opt.id)) return err(op, `Duplicate option id “${opt.id}”.`);
            oids.add(opt.id);
            q.options!.push(opt);
          });
        }
      } else if (rq.options != null && q.type) err([...p, 'options'], `${q.type} does not take options.`);

      if (rq.allow_other != null) {
        if (typeof rq.allow_other !== 'boolean') err([...p, 'allow_other'], 'allow_other must be true or false.');
        else if (q.type && !canAllowOther(q.type)) err([...p, 'allow_other'], 'allow_other only works on single_choice and multi_choice.');
        else q.allow_other = rq.allow_other;
      }

      if (q.type === 'scale') {
        const min = rq.min ?? DEFAULT_SCALE.min;
        const max = rq.max ?? DEFAULT_SCALE.max;
        if (!Number.isInteger(min)) err([...p, 'min'], 'min must be a whole number.');
        if (!Number.isInteger(max)) err([...p, 'max'], 'max must be a whole number.');
        if (Number.isInteger(min) && Number.isInteger(max)) {
          if ((min as number) >= (max as number)) err([...p, 'max'], 'max must be greater than min.');
          else if ((max as number) - (min as number) > 10) err([...p, 'max'], 'A scale can have at most 11 steps.');
          else (q.min = min as number), (q.max = max as number);
        }
        for (const k of ['min_label', 'max_label'] as const) {
          if (rq[k] != null) typeof rq[k] === 'string' ? (q[k] = rq[k] as string) : err([...p, k], `${k} must be text.`);
        }
      } else {
        for (const k of ['min', 'max', 'min_label', 'max_label']) if (rq[k] != null) err([...p, k], `${k} only applies to scale questions.`);
      }
      def.questions.push(q);
    });
  }

  return issues.length ? { def: null, issues } : { def, issues: [] };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

function cleanYamlMessage(m: string): string {
  return m.split('\n')[0].replace(/ at line \d+, column \d+:?$/, '');
}

// ---------------------------------------------------------------------------------------------
// Serialise

export function toYaml(def: FormDef): string {
  const obj: Record<string, unknown> = { title: def.title };
  if (def.description) obj.description = def.description;
  obj.questions = def.questions.map((q) => {
    const o: Record<string, unknown> = { id: q.id, type: q.type, label: q.label };
    if (q.help) o.help = q.help;
    if (q.required) o.required = true;
    if (q.options) o.options = q.options.map((op) => (op.id === op.label ? op.label : { id: op.id, label: op.label }));
    if (q.allow_other) o.allow_other = true;
    if (q.type === 'scale') {
      o.min = q.min ?? DEFAULT_SCALE.min;
      o.max = q.max ?? DEFAULT_SCALE.max;
      if (q.min_label) o.min_label = q.min_label;
      if (q.max_label) o.max_label = q.max_label;
    }
    return o;
  });
  if (def.closes_at) obj.closes_at = def.closes_at;
  if (def.confirmation) obj.confirmation = def.confirmation;
  const doc = new Document(obj);
  visit(doc, {
    Map(_, node) {
      // `{ id: beach, label: Beach }` on one line, like the docs.
      if (node.items.length === 2 && node.items.every((p) => ['id', 'label'].includes(String((p.key as { value?: unknown })?.value)))) node.flow = true;
    },
  });
  return doc.toString({ lineWidth: 0 });
}

// ---------------------------------------------------------------------------------------------
// Option + answer helpers

export function optionLabel(q: FormQuestion, id: string): string {
  return q.options?.find((o) => o.id === id)?.label ?? id;
}

/** Human text for an answer (table cells, detail drawer, CSV). */
export function answerText(q: FormQuestion | undefined, v: AnswerValue | undefined): string {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) return v.map((x) => (q ? optionLabel(q, x) : x)).join('; ');
  if (typeof v === 'string' && q && hasOptions(q.type)) return optionLabel(q, v);
  return String(v);
}

export function isClosedByDate(def: FormDef, now = Date.now()): boolean {
  return !!def.closes_at && Date.parse(def.closes_at) <= now;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns an error message for one answer, or undefined when it is fine. `v` undefined = unanswered. */
export function validateAnswer(q: FormQuestion, v: AnswerValue | undefined): string | undefined {
  const empty = v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
  if (empty) {
    if (!q.required) return undefined;
    switch (q.type) {
      case 'single_choice':
      case 'multi_choice':
      case 'dropdown':
        return 'Please choose an answer.';
      case 'rating':
      case 'scale':
        return 'Please pick a score.';
      case 'yes_no':
        return 'Please choose yes or no.';
      default:
        return 'This question is required.';
    }
  }
  if (q.type === 'email' && !EMAIL_RE.test(String(v))) return 'Enter an email address like name@example.com.';
  if (q.type === 'number' && typeof v !== 'number') return 'Enter a number.';
  if (q.type === 'date' && !(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)))) return 'Pick a valid date.';
  if (q.type === 'long_text' && String(v).length > 10000) return 'Please keep it under 10,000 characters.';
  return undefined;
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'long' });
}
