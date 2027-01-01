<script>
  // Write one JavaScript function; tests call it with fixed inputs
  import Editor from '../Editor.svelte';
  import { runFunction } from '../../lib/run/jsrun.js';
  import { progress, record } from '../../lib/state.svelte.js';
  import { canon } from '../../lib/logic/acts.js';

  let { act } = $props();
  // Initial value only: the lesson remounts this for each activity
  // svelte-ignore state_referenced_locally
  let code = $state(act.start);
  let rows = $state(null);
  let fails = $state(0);
  let solution = $state(false);
  const done = $derived(!!progress.acts[act.id]?.done);
  const show = (v) => JSON.stringify(v);

  async function check() {
    const out = await runFunction(code, act.name, act.tests.map((t) => t.input));
    rows = act.tests.map((t, i) => ({ label: t.label, want: t.want, ...out[i], ok: !out[i].error && canon(out[i].output) === canon(t.want) }));
    const ok = rows.every((r) => r.ok);
    if (!ok) fails += 1;
    record(act.id, ok);
  }
</script>

<p>{act.task}</p>
<Editor label="Your function" bind:value={code} indent={2} />
<div class="bar">
  <button class="primary" onclick={check}>Run the tests</button>
  <button class="ghost" onclick={() => { code = act.start; rows = null; }}>Start again</button>
  {#if fails >= 2 && !solution}<button class="ghost" onclick={() => (solution = true)}>Show a solution</button>{/if}
</div>
{#if rows}
  <h3>Tests</h3>
  {#each rows as r}
    <div class="row"><span>{r.label}</span><span class={r.ok ? 'ok' : 'no'}>{r.ok ? 'passed' : r.error ? r.error : 'returned ' + show(r.output) + ', expected ' + show(r.want)}</span></div>
  {/each}
{/if}
{#if solution}<h3>A solution</h3><pre class="msg">{act.solution}</pre>{/if}
{#if done && !rows}<p class="ok small">Done: every test passed earlier.</p>{/if}

<style>
  .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px}
  h3{margin:20px 0 4px;font-size:15px}
</style>
