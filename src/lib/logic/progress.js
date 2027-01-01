// Progress rules over a plain progress object, so they can be tested without Svelte
import { solved, questionPoints, predictPoints, codePoints, STEP, HANDS } from './score.js';

export const empty = () => ({ tried: {}, drills: {}, miss: {}, guess: {}, code: {}, steps: {}, variants: {}, variantPicks: {}, hands: {}, acts: {}, evidence: [] });

export const runKeys = (stations, id) => Object.keys(stations[id].runs);
export const ranCount = (p, stations, id) => runKeys(stations, id).filter((k) => p.guess[id + ':' + k] !== undefined).length;

export function done(p, stations, examples, id) {
  return ranCount(p, stations, id) === runKeys(stations, id).length
    && examples.filter((x) => x.node === id).every((x) => solved(p.tried[x.id]));
}

export const ready = (p, stations, examples, c) => !done(p, stations, examples, c.id) && c.requires.every((r) => done(p, stations, examples, r));

export function points(p, stations) {
  let n = 0;
  for (const t of Object.values(p.tried)) n += questionPoints(t);
  for (const t of Object.values(p.variants)) n += questionPoints(t);
  for (const v of Object.values(p.drills)) n += v;
  for (const [k, g] of Object.entries(p.guess)) {
    const [id, combo] = k.split(':');
    n += predictPoints(g, stations[id].runs[combo].a);
  }
  for (const c of Object.values(p.code)) n += c.passed ? codePoints(c.runs) : 0;
  n += Object.keys(p.steps).length * STEP;
  n += Object.keys(p.hands).length * HANDS;
  return n;
}
