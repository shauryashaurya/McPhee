// Checking rules for lesson activities, and lesson and concept progress; pure, so tests can run them
import { outcomeOf } from './check.js';

const at = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const progressOf = (events = []) => events.filter((e) => e.method === 'notifications/progress').map((e) => e.params.progress);

// Whether one response meets an expectation; why lists every part that does not
// e: {status, outcome, code, contains, lacks, at: {path: value}, header: {name: text}, progress: n}
export function expect(e, got) {
  if (!got) return { ok: false, why: ['No response came back'] };
  if (got.error) return { ok: false, why: [got.error] };
  const why = [];
  const reply = got.reply;
  if (e.status !== undefined && got.status !== e.status) why.push(`HTTP ${got.status}, expected ${e.status}`);
  if (e.outcome && outcomeOf(reply) !== e.outcome) why.push(`${outcomeOf(reply)}, expected ${e.outcome}`);
  if (e.code !== undefined && reply?.error?.code !== e.code) why.push(`error code ${reply?.error?.code ?? 'none'}, expected ${e.code}`);
  // Text checks read every event of a stream, or the reply
  const text = got.events?.length ? JSON.stringify(got.events) : typeof reply === 'string' ? reply : JSON.stringify(reply ?? '');
  if (e.contains && !text.includes(e.contains)) why.push(`the reply does not contain "${e.contains}"`);
  if (e.lacks && text.includes(e.lacks)) why.push(`the reply still contains "${e.lacks}"`);
  for (const [p, v] of Object.entries(e.at || {})) {
    const a = at(reply, p);
    if (JSON.stringify(a) !== JSON.stringify(v)) why.push(`${p} is ${JSON.stringify(a)}, expected ${JSON.stringify(v)}`);
  }
  for (const [k, v] of Object.entries(e.header || {})) {
    if (!String(got.headers?.[k] ?? '').includes(v)) why.push(`header ${k} does not contain "${v}"`);
  }
  if (e.progress !== undefined) {
    const p = progressOf(got.events);
    if (p.length !== e.progress) why.push(`${p.length} progress notifications, expected ${e.progress}`);
    else if (p.some((x, i) => i && x <= p[i - 1])) why.push('progress did not increase each time');
  }
  return { ok: why.length === 0, why };
}

// Assign: each item has one right category; answers maps item index to the picked category
export const checkAssign = (items, answers) => items.map((it, i) => answers[i] === it.cat);

// Order: items are authored in the right order; order is the learner's list of item indexes
export const checkOrder = (order) => order.map((idx, pos) => idx === pos);

// Choice: right when exactly the right options are picked
export function checkChoice(options, picked) {
  const want = options.map((o, i) => (o.right ? i : -1)).filter((i) => i >= 0);
  return want.length === picked.length && want.every((i) => picked.includes(i));
}

// Points for a finished activity: 10 on the first check, 5 on the second, 2 after; labs 10 when done
export function actPoints(a, rec) {
  if (!rec?.done) return 0;
  if (a.type === 'lab') return 10;
  return [10, 5][rec.tries - 1] ?? 2;
}

// Lesson and concept progress over a plain progress object
export const isDone = (p, id) => !!p.acts[id]?.done;
export const lessonCount = (p, lesson) => lesson.acts.filter((a) => isDone(p, a.id)).length;
export const actsFor = (lessons, concept) => lessons.flatMap((l) => l.acts.filter((a) => a.concepts.includes(concept)));
export function conceptDone(p, lessons, concept) {
  const list = actsFor(lessons, concept);
  return list.length > 0 && list.every((a) => isDone(p, a.id));
}
export const conceptReady = (p, lessons, c) => !conceptDone(p, lessons, c.id) && c.requires.every((r) => conceptDone(p, lessons, r));
export const lessonPoints = (p, lesson) => lesson.acts.reduce((n, a) => n + actPoints(a, p.acts[a.id]), 0);

// JSON with object keys sorted, so a code answer is not marked wrong for the order of its keys
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
export const canon = (v) => JSON.stringify(sorted(v));
