<script>
  // Put each item in a category; checking marks each one, and explains the ones that are right
  import { checkAssign } from '../../lib/logic/acts.js';
  import { mixed } from '../../lib/lessons/view.js';
  import { ui, progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
  const items = $derived(mixed(act.items, ui.seed, act.id));
  const done = $derived(!!progress.acts[act.id]?.done);
  let answers = $state({});
  let marks = $state(null);
  let reveal = $state(false);
  $effect(() => { if (done && !marks) { answers = Object.fromEntries(act.items.map((it, i) => [i, it.cat])); marks = act.items.map(() => true); } });

  function pick(i, cat) { if (done) return; answers[i] = cat; marks = null; }
  function check() {
    marks = checkAssign(act.items, answers);
    record(act.id, marks.every(Boolean));
  }
  const tries = $derived(progress.acts[act.id]?.tries ?? 0);
</script>

<p class="q">{act.prompt}</p>
{#each items as it}
  <div class={['item', marks && (marks[it.i] ? 'right' : 'wrong')]}>
    {#if it.code}<pre>{it.text}</pre>{:else}<p>{it.text}</p>{/if}
    <div class="cats" role="group" aria-label="Category">
      {#each act.cats as c}
        <button class={['pill', { right: answers[it.i] === c }]} aria-pressed={answers[it.i] === c} onclick={() => pick(it.i, c)}>{c}</button>
      {/each}
    </div>
    {#if marks && marks[it.i]}<p class="small why">{it.why}</p>{/if}
    {#if reveal && marks && !marks[it.i]}<p class="small why">Answer: {it.cat}. {it.why}</p>{/if}
  </div>
{/each}
{#if !done}
  <button class="primary go" disabled={Object.keys(answers).length < act.items.length} onclick={check}>Check</button>
  {#if marks}<span class="small no" role="status">{marks.filter((m) => !m).length} not right yet.</span>{/if}
  {#if marks && tries >= 2 && !reveal}<button class="ghost" onclick={() => (reveal = true)}>Show the answers</button>{/if}
{/if}

<style>
  .q{margin:0 0 8px;font-weight:600}
  .item{padding:10px 12px;margin-top:8px;border:1px solid var(--rule);border-left-width:3px;border-radius:4px}
  .item.right{border-left-color:var(--teal)}
  .item.wrong{border-left-color:var(--bad)}
  .item p{margin:0}
  .cats{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .cats .pill{min-height:32px;font-size:13px}
  .why{margin-top:6px!important;color:var(--mute)}
  .go{margin:12px 12px 0 0}
</style>
