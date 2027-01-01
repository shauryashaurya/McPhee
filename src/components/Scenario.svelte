<script>
  // Choose a scenario, predict, then step through the recorded messages beside the server code
  // id keys the predictions; w is a workstation sheet; ts is the TypeScript recording of it, if any
  import Tabs from './Tabs.svelte';
  import { chosen, stepLabel, stepDir, visibleSteps } from '../lib/logic/station.js';
  import { progress } from '../lib/state.svelte.js';
  import Exchange from './Exchange.svelte';

  let { id, w, ts = null, intro } = $props();
  let pick = $state([]);
  let at = $state(0);
  let lang = $state('py');

  const sel = $derived(chosen(w, pick));
  const combo = $derived(sel.join('|'));
  const key = $derived(id + ':' + combo);
  const run = $derived(lang === 'ts' && ts ? ts.runs[combo] : w.runs[combo]);
  const tsRun = $derived(ts ? ts.runs[combo] : null);
  const guess = $derived(progress.guess[key]);
  const answer = $derived(w.runs[combo].a);
  const steps = $derived(visibleSteps(run, guess !== undefined).map(([label, text]) => ({ label: stepLabel(label, text), dir: stepDir(label), text })));

  function choose(i, j) { const p = [...sel]; p[i] = j; pick = p; at = 0; }
  function predict(c) {
    if (guess !== undefined) return;
    progress.guess[key] = c;
    at = run.steps.length - 1;
  }
</script>

<div class="cols">
  <section class="col left">
    {@render intro?.()}
    {#each w.axes as [name, options], i}
      <div class="axis">
        <div class="name">{name}</div>
        {#each options as o, j}
          <button class="chip" aria-pressed={sel[i] === j} onclick={() => choose(i, j)}>{o}</button>
        {/each}
      </div>
    {/each}
  </section>

  <section class="col mid">
    {#if w.simulated}
      <p class="warn">{typeof w.simulated === 'string' ? 'Partly simulated. ' + w.simulated : 'Simulated from the extension overview. No server produced these messages.'}</p>
    {/if}
    <div class="ask">{w.ask}</div>
    <div class="choices">
      {#each w.choices as c}
        <button class={['pill', { answer: guess !== undefined && c === answer, right: guess === c && c === answer, wrong: guess === c && c !== answer }]} onclick={() => predict(c)}>{c}</button>
      {/each}
    </div>
    <div class="note" aria-live="polite">
      {#if guess !== undefined}
        <p class="rise"><strong class={guess === answer ? 'ok' : 'no'}>{guess === answer ? 'As you predicted.' : 'Not as predicted: ' + answer + '.'}</strong> {w.runs[combo].note}</p>
        {#if tsRun && tsRun.a !== answer}
          <p class="rise diff">The TypeScript SDK answers differently: <strong>{tsRun.a}</strong>. {tsRun.note}</p>
        {/if}
      {:else}
        <p class="small mute">Predict first. The rest of the exchange appears after.</p>
      {/if}
    </div>
    {#if ts}<p class="small mute">Showing messages recorded from the {lang === 'ts' ? 'TypeScript' : 'Python'} server.</p>{/if}
    <Exchange {steps} bind:at lanes={false} />
  </section>

  <section class="col right">
    {#if ts}
      <Tabs label="Server language" items={[['py', 'Python server'], ['ts', 'TypeScript server']]} value={lang} pick={(id) => { lang = id; at = 0; }} />
    {:else}
      <div class="name">Server code behind these answers</div>
    {/if}
    <pre class="panel code">{lang === 'ts' && ts ? ts.code : w.code}</pre>
  </section>
</div>

<style>
  .left{flex:1 1 300px;padding-left:32px}
  .mid{flex:3 1 460px}
  .right{flex:2 1 380px;padding-right:32px}
  .axis{margin-top:20px}
  .name{font-weight:600;margin-bottom:6px}
  .ask{font-weight:600;font-size:18px}
  .choices{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 8px}
  .note{min-height:56px}
  .note p{margin:0 0 4px}
  .diff{padding:6px 10px;border-left:3px solid var(--amber)}
  .code{margin-top:8px;line-height:1.65}
</style>
