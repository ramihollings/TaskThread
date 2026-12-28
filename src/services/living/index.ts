import {z} from 'zod';
import type {Story} from '../interests/feed';
import type {Snapshot} from '../interests/snapshot';
import type {Entry} from '../notebook/recall';

// Decisions point at a specific revision of a source. Keep the actual text in
// Notebook so deleting an original never leaves a second copy in the timeline.
const ref = z.object({
  key: z
    .string()
    .min(1)
    .max(2060)
    .regex(/^(Note|Story):.+$/),
  updated: z.number().finite(),
});
const thread = z.string().min(1).max(4000);
const question = z.object({
  label: thread,
  prompt: z.string().trim().min(1).max(220),
  anchor: ref,
});
const decision = z
  .object({
    label: thread,
    at: z.number().finite(),
    from: ref,
    action: z.enum([
      'context',
      'replace',
      'uncertain',
      'dismiss',
      'verify',
      'flag',
    ]),
    to: ref.optional(),
    revision: z
      .string()
      .regex(/^\d+-\d+$/)
      .max(64)
      .optional(),
  })
  .refine(d => {
    const adds = ['context', 'replace', 'uncertain'].includes(d.action);
    return (
      !!d.to === adds &&
      (d.action === 'replace' ||
        !!d.revision === (adds || d.action === 'dismiss')) &&
      (!d.to ||
        ((!d.revision || d.to.key.startsWith('Note:')) &&
          d.to.key !== d.from.key))
    );
  });
export const livingSchema = z.object({
  questions: z
    .array(question)
    .max(100)
    .refine(q => new Set(q.map(item => item.label)).size === q.length),
  history: z.array(decision).max(20000),
});
export type LivingData = z.infer<typeof livingSchema>;
export type Decision = z.infer<typeof decision>;
export type Question = z.infer<typeof question>;
export type Book = Pick<Snapshot, 'notes' | 'saved'> & {living?: LivingData};

export const reference = ({key, updated}: Entry) => ({key, updated});

export function reconcileLiving(
  living: LivingData | undefined,
  book: Pick<Snapshot, 'notes' | 'saved'>,
): LivingData | undefined {
  if (!living) return;
  const revisions = new Map<string, number>();
  for (const note of book.notes) revisions.set('Note:' + note.id, note.updated);
  for (const story of book.saved)
    revisions.set('Story:' + story.url, story.date);
  const exists = (r: Decision['from']) => revisions.get(r.key) === r.updated;
  const questions = living.questions.filter(q => exists(q.anchor));
  // Removing one half of a comparison must never silently promote an
  // uncertain or superseded source to a current answer.
  const history: Decision[] = [];
  for (const d of living.history) {
    const from = exists(d.from);
    const to = d.to && exists(d.to);
    if (from && (!d.to || to)) history.push(d);
    else if (
      (d.action === 'replace' && from) ||
      (d.action === 'uncertain' && to)
    ) {
      history.push({
        label: d.label,
        at: d.at,
        action: 'flag',
        from: from ? d.from : d.to!,
      });
    }
  }
  if (!questions.length && !history.length) return;
  if (
    questions.length === living.questions.length &&
    history.length === living.history.length &&
    history.every((d, i) => d === living.history[i])
  )
    return living;
  return {questions, history};
}

type Status = 'Earlier' | 'Needs review' | 'Verified' | 'Current';
const cached = new WeakMap<LivingData, Map<string, Status>>();
export function statusOf(living: LivingData | undefined, key: string): Status {
  if (!living) return 'Current';
  let states = cached.get(living);
  if (!states) {
    states = new Map();
    for (let i = living.history.length - 1; i >= 0; i--) {
      const {action, from, to} = living.history[i];
      if (action === 'replace' && to) states.set(from.key, 'Earlier');
      if (action === 'uncertain' && to) states.set(to.key, 'Needs review');
      if (action === 'flag') states.set(from.key, 'Needs review');
      if (action === 'verify') states.set(from.key, 'Verified');
    }
    cached.set(living, states);
  }
  return states.get(key) ?? 'Current';
}

export const isSuperseded = (living: LivingData | undefined, key: string) =>
  statusOf(living, key) === 'Earlier';
export const isUncertain = (living: LivingData | undefined, key: string) =>
  statusOf(living, key) === 'Needs review';
export const currentSource = (living: LivingData | undefined, key: string) =>
  !isSuperseded(living, key) && !isUncertain(living, key);

// A lightweight deduplication hint only. Never authorize a write on this basis.
// A new title or excerpt at an existing address can trigger a fresh review.
export function revisionOf(story: Story) {
  const content = [story.title, story.summary]
    .join(' ')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  let id = 1;
  for (let i = 0; i < content.length; i++)
    id = (id * 31 + content.charCodeAt(i)) % 4294967291;
  return content.length + '-' + id;
}

export function followQuestion(
  book: Book,
  label: string,
  prompt: string,
  anchor: Entry,
) {
  const questions = (book.living?.questions ?? []).filter(
    q => q.label !== label,
  );
  if (prompt.trim())
    questions.unshift(
      question.parse({label, prompt, anchor: reference(anchor)}),
    );
  if (questions.length > 100) throw Error('Question limit reached');
  return {questions, history: book.living?.history ?? []};
}

export function record(book: Book, change: Decision): LivingData {
  if ((book.living?.history.length ?? 0) >= 20000)
    throw Error('Review history full');
  decision.parse(change);
  return {
    questions: book.living?.questions ?? [],
    history: [change, ...(book.living?.history ?? [])],
  };
}

// Only change the latest decision affecting these sources. A new clip stays
// in Notebook but is held for review when a replacement is undone.
export function undoable(data: LivingData, change: Decision) {
  const index = data.history.indexOf(change);
  const touched = new Set([
    change.from.key,
    ...(change.to ? [change.to.key] : []),
  ]);
  return (
    index >= 0 &&
    !data.history
      .slice(0, index)
      .some(d => touched.has(d.from.key) || (d.to && touched.has(d.to.key)))
  );
}

export function undo(data: LivingData, change: Decision): LivingData {
  if (!undoable(data, change))
    throw Error('A newer review depends on this change.');
  const history = data.history.filter(d => d !== change);
  if (change.action === 'replace' && change.revision && change.to) {
    history.unshift({...change, action: 'uncertain', at: Date.now()});
  }
  return {...data, history};
}
