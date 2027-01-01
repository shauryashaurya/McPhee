<script>
  // Predict what a recorded exchange does, then see the recording and explain it
  import Pick from './Pick.svelte';
  import Exchange from '../Exchange.svelte';
  import { recordedRun, stepsOf } from '../../lib/lessons/view.js';
  import { progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
  const run = $derived(recordedRun(act.ref));
  const tsRun = $derived(act.also === 'ts' ? recordedRun(act.ref, true) : null);
  const done = $derived(!!progress.acts[act.id]?.done);
  let seen = $state(false);
  let at = $state(0);
  let atTs = $state(0);
  $effect(() => { if (done) seen = true; });
  const steps = $derived(stepsOf(run));
</script>

{#if !seen}
  <p class="small mute">The first message of the recording:</p>
  <Exchange steps={steps.slice(0, 1)} />
{/if}
<Pick options={act.options} prompt={act.prompt} key={act.id} done={seen} oncheck={(ok) => { if (ok) seen = true; else record(act.id, false); }} />

{#if seen}
  <h3>Recorded on the Python SDK 2.4.1</h3>
  <Exchange {steps} bind:at />
  {#if tsRun}
    <h3>Recorded on the TypeScript SDK 2.6.0</h3>
    <Exchange steps={stepsOf(tsRun)} bind:at={atTs} />
  {/if}
  <Pick options={act.reason.options} prompt={act.reason.prompt} key={act.id + 'r'} {done} oncheck={(ok) => record(act.id, ok)} />
{/if}

<style>h3{margin:20px 0 8px;font-size:15px}</style>
