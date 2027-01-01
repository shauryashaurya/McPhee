<script>
  // Predicted performance from Bayesian Knowledge Tracing over every check in this tab
  import BarChart from './charts/BarChart.svelte';
  import LineChart from './charts/LineChart.svelte';
  import { trace, lessonForecast, predict, PRIOR, LEARN, SLIP, MASTERED } from '../lib/logic/bkt.js';
  import { lessons, allActs } from '../lib/lessons/index.js';
  import { concepts, conceptById } from '../lib/data.js';
  import { progress, placeOf } from '../lib/state.svelte.js';

  const actById = Object.fromEntries(allActs.map((a) => [a.id, a]));
  const ids = concepts.map((c) => c.id);
  const model = $derived(trace(progress.evidence, actById, ids));
  const pct = (v) => Math.round(v * 100) + '%';
  // A four-option question is the common reference for "next attempt": one in four by luck
  const FOUR = 0.25;

  const status = (c) => (model.now[c] >= MASTERED ? 'Mastered' : model.history[c].length ? 'Learning' : 'Not started');
  const rows = $derived(concepts.map((c) => {
    const h = model.history[c.id];
    return { c, lesson: placeOf(c.id).lesson.n, checks: h.length, right: h.filter((x) => x.ok).length, p: model.now[c.id], next: predict(model.now[c.id], FOUR), status: status(c.id) };
  }));
  const mastered = $derived(rows.filter((r) => r.status === 'Mastered').length);
  const right = $derived(progress.evidence.filter((e) => e.ok).length);
  const overall = $derived(lessons.reduce((s, l) => s + lessonForecast(l, model.now), 0) / lessons.length);

  // One bar per lesson: the predicted share of its activities right at the next attempt
  const bars = $derived(lessons.map((l) => {
    const own = [...new Set(l.acts.map((a) => a.concepts[0]))];
    const checks = progress.evidence.filter((e) => actById[e.act]?.lesson === l.id);
    return {
      label: l.n + '. ' + l.title, value: lessonForecast(l, model.now),
      tip: ['Predicted right at the next attempt: ' + pct(lessonForecast(l, model.now)),
        'Concepts mastered: ' + own.filter((c) => model.now[c] >= MASTERED).length + ' of ' + own.length,
        'Checks here: ' + checks.length + ' (' + checks.filter((e) => e.ok).length + ' right)'],
    };
  }));

  // The line chart follows one concept; it starts on the one checked most recently
  let picked = $state('');
  const last = $derived(progress.evidence.length ? actById[progress.evidence.at(-1).act]?.concepts[0] : 'roles');
  const shown = $derived(picked || last || 'roles');
  const line = $derived([
    { value: PRIOR, tip: ['Starting chance, before any evidence'] },
    ...model.history[shown].map((h) => ({ value: h.after, ok: h.ok,
      tip: [actById[h.act].title, (h.ok ? 'Right' : 'Wrong') + ', from ' + pct(h.before) + ' to ' + pct(h.after)] })),
  ]);
</script>

<h2>Predicted performance</h2>
<p>Each concept is modelled as either learned or not yet learned, a two-state Markov chain you cannot observe directly. Every check you make is evidence. Bayes' rule turns it into the <strong>chance you have learned the concept</strong>, allowing for a lucky <strong>guess</strong> and for a <strong>slip</strong> by someone who knows it; after each practice you may also move to learned (<strong>learn</strong>). This is Bayesian Knowledge Tracing. It is an estimate from this tab only; a reload resets every concept to the starting chance.</p>
<div class="params small mono">
  <span>start {pct(PRIOR)}</span><span>learn {pct(LEARN)}</span><span>slip {pct(SLIP)}</span><span>guess: 1 in the number of possible answers for a question, 5% for sorting and code</span><span>mastered at {pct(MASTERED)}</span>
</div>

<div class="tiles">
  <div class="tile"><div class="big">{mastered}<span class="of">&nbsp;of {concepts.length}</span></div><div class="small mute">concepts mastered</div></div>
  <div class="tile"><div class="big">{pct(overall)}</div><div class="small mute">predicted right at the next attempt, all lessons</div></div>
  <div class="tile"><div class="big">{progress.evidence.length}</div><div class="small mute">checks recorded, {right} right</div></div>
</div>

<h3>By lesson</h3>
<BarChart rows={bars} label="Predicted share of each lesson's activities right at the next attempt" />

<h3>One concept over time</h3>
<div class="pick">
  <label class="small" for="concept">Concept</label>
  <select id="concept" value={shown} onchange={(e) => (picked = e.currentTarget.value)}>
    {#each concepts as c, i}<option value={c.id}>{i + 1}. {c.title} ({model.history[c.id].length} {model.history[c.id].length === 1 ? 'check' : 'checks'})</option>{/each}
  </select>
</div>
{#if model.history[shown].length}
  <LineChart points={line} mark={MASTERED} markLabel="mastered" label="Chance {conceptById[shown].title} is learned after each check" />
  <details>
    <summary class="small">Table of these checks</summary>
    <table>
      <thead><tr><th>Check</th><th>Activity</th><th>Answer</th><th>Chance learned before</th><th>After</th></tr></thead>
      <tbody>
        {#each model.history[shown] as h, i}
          <tr><td>{i + 1}</td><td>{actById[h.act].title}</td><td>{h.ok ? 'right' : 'wrong'}</td><td>{pct(h.before)}</td><td>{pct(h.after)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
{:else}
  <p class="small mute">No checks for {conceptById[shown].title} yet, so its chance is the starting {pct(PRIOR)}.</p>
{/if}

<h3>Every concept</h3>
<table>
  <thead><tr><th>Concept</th><th>Lesson</th><th>Checks</th><th>Chance learned</th><th>Right at the next four-option question</th><th>Status</th></tr></thead>
  <tbody>
    {#each rows as r}
      <tr><td>{r.c.title}</td><td>{r.lesson}</td><td>{r.checks ? r.right + ' right of ' + r.checks : '-'}</td><td>{pct(r.p)}</td><td>{pct(r.next)}</td><td>{r.status}</td></tr>
    {/each}
  </tbody>
</table>

<style>
  .params{display:flex;flex-wrap:wrap;gap:6px 18px;margin:8px 0 16px;color:var(--mute)}
  .tiles{display:flex;flex-wrap:wrap;gap:16px;margin:8px 0 8px}
  .tile{flex:1 1 200px;padding:14px 16px;border:1px solid var(--rule);border-radius:6px}
  .big{font-family:'Schibsted Grotesk',sans-serif;font-size:34px;font-weight:700;line-height:1.1}
  .of{font-size:16px;font-weight:400;color:var(--mute)}
  h3{margin:28px 0 8px;font-size:17px}
  .pick{display:flex;gap:10px;align-items:center;margin-bottom:8px}
  select{min-height:36px;padding:0 6px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:4px;font-size:14px}
  details{margin-top:10px}
  table{border-collapse:collapse;width:100%;font-size:14px}
  th{text-align:left;font-weight:600;border-bottom:1px solid var(--ink);padding:6px 12px 6px 0}
  td{border-bottom:1px solid var(--rule);padding:6px 12px 6px 0;font-variant-numeric:tabular-nums}
</style>
