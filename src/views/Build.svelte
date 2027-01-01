<script>
  // Guided build of one server, each step checked by running it; then two servers in one host
  import Tabs from '../components/Tabs.svelte';
  import { build, multi } from '../lib/data.js';
  import { checkStep } from '../lib/logic/check.js';
  import { exchange } from '../lib/logic/exchange.js';
  import { progress } from '../lib/state.svelte.js';
  import { run, warm } from '../lib/run/runner.js';
  import Editor from '../components/Editor.svelte';
  import RunResult from '../components/RunResult.svelte';
  import Exchange from '../components/Exchange.svelte';
  import Scenario from '../components/Scenario.svelte';

  const steps = build.steps;
  let lang = $state('py');
  let at = $state(0);
  let code = $state({ py: steps[0].py.start, ts: steps[0].ts.start });
  let fails = $state({});
  let running = $state(false);
  let result = $state(null);
  let msg = $state(0);

  const step = $derived(steps[at]);
  const sKey = $derived(step ? step.id + ':' + lang : '');
  const rows = $derived(result && !result.error ? checkStep(step.expect, result.calls).map((c, i) => ({
    ...c, label: step.calls[Math.min(i, step.calls.length - 1)].body.method + ': expect ' + c.want,
  })) : []);
  // The live exchange, in the same shape as a recorded example
  const live = $derived(result && !result.error ? exchange({ kind: '', calls: step.calls.map((c, i) => ({ ...c, ...result.calls[i] })) }) : []);

  function go(i) { at = i; result = null; msg = 0; }
  async function check() {
    running = true;
    result = null;
    const r = await run(lang, code[lang], step.calls);
    result = { ...r, lang, step: at };
    const ok = !r.error && checkStep(step.expect, r.calls).every((c) => c.ok);
    if (ok) progress.steps[sKey] = true;
    else fails[sKey] = (fails[sKey] || 0) + 1;
    running = false;
  }
  const passed = (i, l = lang) => !!progress.steps[steps[i].id + ':' + l];
</script>

<div class="cols">
  <nav class="col list" aria-label="Build steps">
    <Tabs label="Server language" items={[['py', 'Python'], ['ts', 'TypeScript']]} value={lang} pick={(id) => { lang = id; result = null; }} />
    <p class="small mute">A quote desk server for a trading team, one feature at a time. Your code carries over from step to step.</p>
    {#each steps as s, i}
      <button class={['item', { cur: i === at }]} aria-current={i === at} onclick={() => go(i)}>
        <span>{i + 1}. {s.title}</span><span class="mono small">{passed(i) ? 'passed' : ''}</span>
      </button>
    {/each}
    <button class={['item', { cur: at === steps.length }]} aria-current={at === steps.length} onclick={() => go(steps.length)}>
      <span>{steps.length + 1}. Two servers in one host</span><span class="mono small"></span>
    </button>
  </nav>

  {#if step}
    <section class="col work">
      <h1>{step.title}</h1>
      <p class="lead">{step.goal}</p>
      <Editor bind:value={code[lang]} label={'Your ' + (lang === 'py' ? 'Python' : 'TypeScript') + ' server'} indent={lang === 'py' ? 4 : 2} />
      <div class="runbar">
        <button class="primary" onclick={check} disabled={running}>{running ? 'Running' : 'Run the checks'}</button>
        <button class="ghost" onclick={() => (code[lang] = step[lang].start)}>Start this step from the reference</button>
      </div>
      {#if (fails[sKey] || 0) >= 2}
        <details>
          <summary>A solution</summary>
          <pre class="panel">{step[lang].solution}</pre>
        </details>
      {/if}
    </section>

    <section class="col out">
      <div class="name">Checks</div>
      <p class="small mute">The same requests a real {lang === 'py' ? 'Python' : 'TypeScript'} client sent to the reference server, sent now to yours, in your browser.</p>
      {#each step.expect as e, i}
        <div class="row"><span>Call {Math.min(i + 1, step.calls.length)}</span><span class="small">{e.outcome}{e.contains ? ', containing ' + e.contains : ''}</span></div>
      {/each}
      {#if running && lang === 'py' && !warm('py')}
        <p class="small mute">The first Python run downloads Pyodide and the MCP SDK, about 10 MB. Later runs take a second.</p>
      {/if}
      {#if result && result.lang === lang && result.step === at}
        {#if rows.length && rows.every((r) => r.ok)}
          <p class="ok rise"><strong>Step passed.</strong> {at < steps.length - 1 ? 'Go on to the next step.' : 'Last, see how a host combines servers.'}</p>
          <button class="primary" onclick={() => go(at + 1)}>Next step</button>
        {:else if !result.error}
          <p class="no rise">Not yet. Read what your server answered.</p>
        {/if}
        <RunResult {result} {rows} />
        {#if live.length}
          <div class="name gap">Your server's messages</div>
          <Exchange steps={live} bind:at={msg} />
        {/if}
      {/if}
    </section>
  {/if}
</div>

{#if !step}
  <Scenario id="multi" w={multi}>
    {#snippet intro()}
      <h1>Two servers in one host</h1>
      <p class="lead">Research and accounting each run a server with a tool named get_price. The host holds one client per server and builds the list the model sees.</p>
      <p class="fact mute">Tool names are unique per server only, so the host must namespace them and route each call back.</p>
    {/snippet}
  </Scenario>
{/if}

<style>
  .list{flex:1 1 240px;padding:20px 20px 20px 32px;position:sticky;top:0;align-self:flex-start;max-height:calc(100vh - 140px);overflow:auto;box-sizing:border-box}
  .item{display:flex;justify-content:space-between;gap:8px;width:100%;min-height:44px;align-items:center;text-align:left;border:0;border-bottom:1px solid var(--rule);background:none;padding:4px 0;font-size:14px}
  .item.cur{font-weight:600;color:var(--accent)}
  .work{flex:3 1 480px}
  .out{flex:2 1 380px;padding-right:32px}
  .runbar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:12px 0}
  .name{font-weight:600;margin-bottom:4px}
  .gap{margin-top:20px}
  details{margin-top:12px}
  summary{cursor:pointer;font-weight:600}
</style>
