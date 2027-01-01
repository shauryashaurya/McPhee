<script>
  // What has been done in this tab: by lesson, by concept, in the build and in practice
  import { practice as examples, concepts, stations, build, multi, SETS } from '../lib/data.js';
  import { solved, questionPoints, codePoints } from '../lib/logic/score.js';
  import { points } from '../lib/logic/progress.js';
  import { lessonCount, lessonPoints, actsFor, isDone } from '../lib/logic/acts.js';
  import { lessons } from '../lib/lessons/index.js';
  import { progress, openLesson } from '../lib/state.svelte.js';
  import Forecast from '../components/Forecast.svelte';
  import { trace, lessonForecast } from '../lib/logic/bkt.js';
  import { allActs } from '../lib/lessons/index.js';

  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
  const sets = $derived(SETS.map(([id, name]) => {
    const l = examples.filter((x) => x.set === id), ids = new Set(l.map((x) => x.id));
    const answered = l.filter((x) => solved(progress.tried[x.id]));
    const first = answered.filter((x) => progress.tried[x.id][0] === 0).length;
    const faults = Object.keys(progress.drills).filter((k) => ids.has(k.split(':')[0])).length;
    const vs = Object.entries(progress.variants).filter(([k]) => ids.has(k.split(':')[0]));
    const fixes = Object.entries(progress.code).filter(([k, c]) => ids.has(k.split(':')[0]) && c.passed);
    const pts = l.reduce((n, x) => n + questionPoints(progress.tried[x.id]), 0) + vs.reduce((n, [, t]) => n + questionPoints(t), 0)
      + Object.entries(progress.drills).filter(([k]) => ids.has(k.split(':')[0])).reduce((n, [, v]) => n + v, 0)
      + fixes.reduce((n, [, c]) => n + codePoints(c.runs), 0);
    return { name, total: l.length, solved: answered.length, first, faults, predicted: vs.filter(([, t]) => t.includes(0)).length, fixes: fixes.length, pts };
  }));
  // The knowledge model's current chances, for the predicted column
  const now = $derived(trace(progress.evidence, Object.fromEntries(allActs.map((a) => [a.id, a])), concepts.map((c) => c.id)).now);
  const byLesson = $derived(lessons.map((l) => {
    const recs = l.acts.map((a) => progress.acts[a.id]).filter((r) => r?.done);
    return { l, done: lessonCount(progress, l), first: recs.filter((r) => r.tries === 1).length, pts: lessonPoints(progress, l) };
  }));
  const byConcept = $derived(concepts.map((c) => {
    const l = actsFor(lessons, c.id);
    return { title: c.title, done: l.filter((a) => isDone(progress, a.id)).length, total: l.length };
  }));
  const total = $derived(points(progress, { ...stations, multi }) + byLesson.reduce((n, x) => n + x.pts, 0));
  const multiRight = $derived(Object.keys(multi.runs).filter((k) => progress.guess['multi:' + k] === multi.runs[k].a).length);
</script>

<div class="page">
  <h1>Progress</h1>
  <p class="lead">Score {total}. Everything here is from this tab and resets on reload.</p>

  <Forecast />

  <h2>Lessons</h2>
  <table>
    <thead><tr><th>Lesson</th><th>Activities done</th><th>Right first time</th><th>Predicted next attempt</th><th>Points</th><th></th></tr></thead>
    <tbody>
      {#each byLesson as x}
        <tr><td>{x.l.n}. {x.l.title}</td><td>{x.done} of {x.l.acts.length}</td><td>{pct(x.first, x.done)}</td><td>{Math.round(100 * lessonForecast(x.l, now))}%</td><td>{x.pts}</td><td><button class="ghost" onclick={() => openLesson(x.l.id)}>Open</button></td></tr>
      {/each}
    </tbody>
  </table>

  <h2>Practice examples</h2>
  <table>
    <thead><tr><th>Set</th><th>Questions solved</th><th>Right first time</th><th>Faults found</th><th>Replies predicted</th><th>Servers fixed</th><th>Points</th></tr></thead>
    <tbody>
      {#each sets as s}
        <tr><td>{s.name}</td><td>{s.solved} of {s.total}</td><td>{pct(s.first, s.solved)}</td><td>{s.faults}</td><td>{s.predicted}</td><td>{s.fixes}</td><td>{s.pts}</td></tr>
      {/each}
    </tbody>
  </table>

  <h2>Concepts</h2>
  <table>
    <thead><tr><th>Concept</th><th>Activities done</th></tr></thead>
    <tbody>
      {#each byConcept as c}
        <tr><td>{c.title}</td><td>{c.done} of {c.total}</td></tr>
      {/each}
    </tbody>
  </table>

  <h2>The capstone build, lesson 11</h2>
  <table>
    <thead><tr><th>Step</th><th>Python</th><th>TypeScript</th></tr></thead>
    <tbody>
      {#each build.steps as s, i}
        <tr><td>{i + 1}. {s.title}</td><td>{progress.steps[s.id + ':py'] ? 'passed' : ''}</td><td>{progress.steps[s.id + ':ts'] ? 'passed' : ''}</td></tr>
      {/each}
      <tr><td>{build.steps.length + 1}. Two servers in one host</td><td colspan="2">{multiRight} of {Object.keys(multi.runs).length} predicted right</td></tr>
    </tbody>
  </table>

</div>

<style>
  .page{padding:24px 32px;max-width:1100px}
  table{border-collapse:collapse;width:100%;font-size:14px}
  th{text-align:left;font-weight:600;border-bottom:1px solid var(--ink);padding:6px 12px 6px 0}
  td{border-bottom:1px solid var(--rule);padding:6px 12px 6px 0;font-variant-numeric:tabular-nums}
</style>
