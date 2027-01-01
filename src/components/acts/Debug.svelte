<script>
  // A recorded exchange that went wrong: click the first line that shows it, then say why
  import Pick from './Pick.svelte';
  import { recordedRun, stepsOf } from '../../lib/lessons/view.js';
  import { progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
  const steps = $derived(stepsOf(recordedRun(act.ref)));
  const done = $derived(!!progress.acts[act.id]?.done);
  let found = $state(false);
  let missed = $state([]);
  $effect(() => { if (done) found = true; });

  function click(key, line) {
    if (found) return;
    if (line.includes(act.mark)) found = true;
    else { missed = [...missed, key]; record(act.id, false); }
  }
</script>

<p class="story">{act.story}</p>
<p class="q">{act.prompt}</p>
<div class="lines">
  {#each steps as s, si}
    <div class="label small mute">{s.label}</div>
    {#each s.text.split('\n') as line, li}
      <button class={['line mono', { wrong: missed.includes(si + ':' + li), right: found && line.includes(act.mark) }]} onclick={() => click(si + ':' + li, line)}>{line || ' '}</button>
    {/each}
  {/each}
</div>
{#if missed.length && !found}<p class="small no" role="status">Not that line. Look for the first place the reply differs from what the request asked for.</p>{/if}
{#if found}
  <p class="small ok" role="status">{act.markWhy}</p>
  <Pick options={act.diagnose.options} prompt={act.diagnose.prompt} key={act.id + 'd'} {done} oncheck={(ok) => record(act.id, ok)} />
{/if}

<style>
  .story{margin:0 0 8px}
  .q{margin:0 0 8px;font-weight:600}
  .lines{background:var(--panel);border-radius:4px;padding:8px 0;max-height:480px;overflow:auto}
  .label{padding:8px 12px 2px;font-weight:600}
  .line{display:block;width:100%;text-align:left;border:0;background:none;padding:0 12px;font-size:12px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
  .line:hover{background:var(--soft)}
  .line.wrong{background:var(--badsoft)}
  .line.right{background:var(--soft);outline:1px solid var(--accent)}
</style>
