<script>
  // Put steps in order by moving them up and down; checking marks each position
  import { checkOrder } from '../../lib/logic/acts.js';
  import { mixed } from '../../lib/lessons/view.js';
  import { ui, progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
  const done = $derived(!!progress.acts[act.id]?.done);
  // Initial value only: the lesson remounts this for each activity
  // svelte-ignore state_referenced_locally
  let order = $state(mixed(act.items, ui.seed, act.id).map((x) => x.i));
  let marks = $state(null);
  $effect(() => { if (done && !marks) { order = act.items.map((_, i) => i); marks = order.map(() => true); } });

  function move(pos, by) {
    const to = pos + by;
    if (done || to < 0 || to >= order.length) return;
    const o = [...order];
    [o[pos], o[to]] = [o[to], o[pos]];
    order = o;
    marks = null;
  }
  function check() {
    marks = checkOrder(order);
    record(act.id, marks.every(Boolean));
  }
</script>

<p class="q">{act.prompt}</p>
<ol>
  {#each order as idx, pos (idx)}
    <li class={[marks && (marks[pos] ? 'right' : 'wrong')]}>
      <span class="text"><span class="mono mute">{pos + 1}.</span> {act.items[idx].text}</span>
      {#if !done}
        <span class="moves">
          <button class="ghost" aria-label="Move up: {act.items[idx].text}" disabled={pos === 0} onclick={() => move(pos, -1)}>Up</button>
          <button class="ghost" aria-label="Move down: {act.items[idx].text}" disabled={pos === order.length - 1} onclick={() => move(pos, 1)}>Down</button>
        </span>
      {/if}
    </li>
  {/each}
</ol>
{#if !done}
  <button class="primary" onclick={check}>Check</button>
  {#if marks}<span class="small no" role="status"> {marks.filter((m) => !m).length} in the wrong place.</span>{/if}
{/if}

<style>
  .q{margin:0 0 8px;font-weight:600}
  ol{padding:0;list-style:none}
  li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:6px 8px;margin-top:6px;border:1px solid var(--rule);border-left-width:3px;border-radius:4px}
  li.right{border-left-color:var(--teal)}
  li.wrong{border-left-color:var(--bad)}
  .moves{display:flex;gap:4px;flex:none}
  .moves button{min-height:30px}
</style>
