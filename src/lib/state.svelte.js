// The only global state: learner progress and which screen is showing. Resets on reload.
import { empty } from './logic/progress.js';
import { concepts, exampleById, rows } from './data.js';
import { layout } from './logic/graph.js';
import { lessons, lessonById } from './lessons/index.js';

export const progress = $state(empty());

export const ui = $state({
  view: 'map',
  lesson: 'l1',
  node: 'roles',
  station: 'roles',
  ex: 'E1',
  set: 'start',
  lang: 'py',
  pos: layout(concepts, false, rows),
  // The learning path's preset, and whether it has been fitted to the board yet
  down: false,
  fitted: false,
  theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  anchor: '',
  seed: 1 + Math.floor(Math.random() * 99999),
});

// Open a lesson; target, if given, is the id of the element to scroll to
export function openLesson(id, target = '') {
  ui.lesson = id;
  ui.anchor = target;
  ui.view = 'lessons';
}

// The lesson that teaches a concept, and where in it: its flow diagram, or its first activity
export function placeOf(id) {
  const l = lessons.find((x) => x.acts.some((a) => a.concepts[0] === id)) || lessons.find((x) => x.acts.some((a) => a.concepts.includes(id)));
  const items = l.sections.flatMap((s) => s.items);
  const x = items.find((i) => i.type === 'flow' && i.concept === id) || items.find((i) => i.concepts?.includes(id));
  return { lesson: l, target: 'act-' + x.id };
}
export function openConcept(id) {
  ui.node = id;
  const p = placeOf(id);
  openLesson(p.lesson.id, p.target);
}

// One piece of evidence for the knowledge model: an activity checked right or wrong
export const observe = (id, ok) => progress.evidence.push({ act: id, ok });

// One check of an activity: counts the try and is evidence; once done it stays done
export function record(id, ok) {
  const r = (progress.acts[id] ||= { tries: 0, done: false });
  if (r.done) return;
  observe(id, ok);
  r.tries += 1;
  if (ok) r.done = true;
}

export const lessonOf = (id) => lessonById[id];

export function openExample(id) {
  ui.ex = id;
  ui.set = exampleById[id].set;
  ui.view = 'practice';
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
