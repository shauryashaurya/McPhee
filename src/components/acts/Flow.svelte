<script>
  // How the messages flow for one concept: pick a scenario, then play or step through the recording
  import Exchange from '../Exchange.svelte';
  import { stations, conceptById } from '../../lib/data.js';
  import { runFor } from '../../lib/logic/station.js';
  import { stepsOf } from '../../lib/lessons/view.js';

  let { concept } = $props();
  const w = $derived(stations[concept]);
  let pick = $state([]);
  let at = $state(0);
  const run = $derived(runFor(w, pick));
  const steps = $derived(stepsOf(run));
  function choose(axis, i) { pick[axis] = i; at = 0; }
</script>

<p class="use">{conceptById[concept].use}</p>
{#if w.simulated}
  <p class="warn small">{typeof w.simulated === 'string' ? 'Partly simulated. ' + w.simulated : 'Simulated from the extension overview. No server produced these messages.'}</p>
{:else}
  <p class="small mute">Recorded on the Python SDK 2.4.1. Pick a case, then press Play or click a message.</p>
{/if}
{#each w.axes as [label, choices], a}
  <div class="axis" role="group" aria-label={label}>
    <span class="small">{label}:</span>
    {#each choices as c, i}
      <button class={["pill", { right: (pick[a] || 0) === i }]} aria-pressed={(pick[a] || 0) === i} onclick={() => choose(a, i)}>{c}</button>
    {/each}
  </div>
{/each}
<div class="flow">
  {#key run}<Exchange {steps} bind:at />{/key}
</div>
<p class="small result"><span class="mute">What happened:</span> {run.a}</p>

<style>
  .use{margin:0 0 6px}
  .axis{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}
  .axis .pill{min-height:32px;font-size:13px}
  .flow{margin-top:8px}
  .result{margin:8px 0 0}
</style>
