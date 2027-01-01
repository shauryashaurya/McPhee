<script>
  // Change a server so that every check passes; checks send real requests to it, in Python or TypeScript
  import Editor from '../Editor.svelte';
  import Tabs from '../Tabs.svelte';
  import { run, warm } from '../../lib/run/runner.js';
  import { expect } from '../../lib/logic/acts.js';
  import { progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
  // Initial value only: the lesson remounts this for each activity
  // svelte-ignore state_referenced_locally
  const langs = Object.keys(act.langs);
  const NAME = { py: 'Python, mcp 2.4.1', ts: 'TypeScript, @modelcontextprotocol/server 2.6.0' };
  let lang = $state(langs[0]);
  let code = $state(Object.fromEntries(langs.map((l) => [l, act.langs[l].start])));
  let result = $state(null);
  let running = $state(false);
  let fails = $state(0);
  let solution = $state(false);
  const done = $derived(!!progress.acts[act.id]?.done);

  async function check() {
    running = true;
    result = null;
    const r = await run(lang, code[lang], act.checks.map((c) => c.call));
    running = false;
    if (r.error) { result = { error: r.error, log: r.log }; fails += 1; return; }
    const rows = act.checks.map((c, i) => ({ label: c.label, ...expect(c.expect, r.calls[i]) }));
    result = { rows, log: r.log };
    const ok = rows.every((x) => x.ok);
    if (!ok) fails += 1;
    record(act.id, ok);
  }
</script>

<p>{act.task}</p>
{#if act.note}<p class="small mute">{act.note}</p>{/if}
{#if langs.length > 1}
  <Tabs label="Server language" items={langs.map((l) => [l, l === 'py' ? 'Python' : 'TypeScript'])} value={lang} pick={(l) => { lang = l; result = null; }} />
{/if}
<p class="small mute">{NAME[lang]}, running in your browser{lang === 'py' && !warm('py') ? '. The first Python run downloads Pyodide and the SDK, about 15 MB' : ''}.</p>
<Editor label="Server code" bind:value={code[lang]} />
<div class="bar">
  <button class="primary" onclick={check} disabled={running}>{running ? 'Running the checks' : 'Run the checks'}</button>
  <button class="ghost" onclick={() => { code[lang] = act.langs[lang].start; result = null; }}>Start again</button>
  {#if fails >= 2 && !solution}<button class="ghost" onclick={() => (solution = true)}>Show a solution</button>{/if}
</div>

{#if result}
  <h3>Checks</h3>
  {#if result.error}
    <pre class="msg bad">{result.error}</pre>
  {:else}
    {#each result.rows as r}
      <div class="row"><span>{r.label}</span><span class={r.ok ? 'ok' : 'no'}>{r.ok ? 'passed' : r.why.join('; ')}</span></div>
    {/each}
    {#if result.rows.every((r) => r.ok)}<p class="ok" role="status">Every check passed.</p>{/if}
  {/if}
  {#if result.log}<pre class="msg">{result.log}</pre>{/if}
{/if}
{#if solution}
  <h3>A solution</h3>
  <pre class="msg">{act.langs[lang].solution}</pre>
{/if}
{#if done && !result}<p class="ok small">Done: every check passed earlier.</p>{/if}

<style>
  .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px}
  h3{margin:20px 0 4px;font-size:15px}
</style>
