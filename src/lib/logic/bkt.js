// Bayesian Knowledge Tracing: each concept is a two-state hidden Markov chain, "not learned" or
// "learned". Every check of an activity is an observation; Bayes' rule updates the chance the
// concept is learned, then the chain may step from "not learned" to "learned" with chance LEARN.
// Pure functions over a list of observations, so the same events always give the same scores.

// Chance a concept is learned before any evidence
export const PRIOR = 0.2;
// Chance of moving to "learned" at each practice opportunity
export const LEARN = 0.15;
// Chance of a wrong answer when the concept is learned
export const SLIP = 0.1;
// At or above this chance a concept counts as mastered, the usual threshold for this model
export const MASTERED = 0.95;

// Chance of a right answer without knowing, by activity type: sorting eight items or writing code
// that passes tests is rarely luck; picking one of four options is luck a quarter of the time
const GUESS = { assign: 0.05, order: 0.05, debug: 0.1, lab: 0.1, fix: 0.05, code: 0.05, hands: 0.05, build: 0.02 };
export function guessOf(act) {
  if (act.type === 'choice' || act.type === 'predict') {
    const n = act.options.length, k = act.options.filter((o) => o.right).length;
    // One chance in "n choose k" of picking exactly the right set at random
    let ways = 1;
    for (let i = 0; i < k; i++) ways = (ways * (n - i)) / (i + 1);
    return 1 / ways;
  }
  return GUESS[act.type] ?? 0.1;
}

// One observation: Bayes' rule on the evidence, then the learning step of the chain
export function update(p, ok, guess) {
  const post = ok ? (p * (1 - SLIP)) / (p * (1 - SLIP) + (1 - p) * guess) : (p * SLIP) / (p * SLIP + (1 - p) * (1 - guess));
  return post + (1 - post) * LEARN;
}

// Chance the next attempt is right, for a concept learned with chance p
export const predict = (p, guess) => p * (1 - SLIP) + (1 - p) * guess;

// Replay observations {act, ok} in order; each updates every concept its activity practises.
// Returns per concept the current chance and its history, one point per observation.
export function trace(events, actById, conceptIds) {
  const now = Object.fromEntries(conceptIds.map((c) => [c, PRIOR]));
  const history = Object.fromEntries(conceptIds.map((c) => [c, []]));
  events.forEach((e, i) => {
    const act = actById[e.act];
    if (!act) return;
    const g = guessOf(act);
    for (const c of act.concepts) {
      if (!(c in now)) continue;
      const before = now[c];
      now[c] = update(before, e.ok, g);
      history[c].push({ n: i + 1, act: e.act, ok: e.ok, before, after: now[c] });
    }
  });
  return { now, history };
}

// Predicted share of a lesson's activities answered right at the next attempt: each activity's
// chance uses the mean learned chance of its concepts and its own guess rate
export function lessonForecast(lesson, now) {
  const each = lesson.acts.map((a) => {
    const p = a.concepts.reduce((s, c) => s + (now[c] ?? PRIOR), 0) / a.concepts.length;
    return predict(p, guessOf(a));
  });
  return each.reduce((s, x) => s + x, 0) / each.length;
}
