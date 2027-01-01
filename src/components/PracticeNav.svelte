<script>
  // The example sets and the examples in the current set, shared by both practice screens
  import Tabs from './Tabs.svelte';
  import { practice, SETS } from '../lib/data.js';
  import { solved } from '../lib/logic/score.js';
  import { progress, ui, openExample } from '../lib/state.svelte.js';
  const x = $derived(practice.find((e) => e.id === ui.ex));
</script>

  <nav class="col list" aria-label="Examples">
    <Tabs cls="sets" label="Example sets" items={SETS} value={ui.set} pick={(id) => openExample(practice.find((e) => e.set === id).id)} />
    {#each practice.filter((e) => e.set === ui.set) as e}
      <button class={['item', { cur: e.id === x.id }]} onclick={() => openExample(e.id)} aria-current={e.id === x.id}>
        <span>{e.title}</span><span class="mono small">{solved(progress.tried[e.id]) ? 'solved' : ''}</span>
      </button>
    {/each}
  </nav>

<style>
  .list{flex:1 1 230px;padding:20px 20px 20px 32px;position:sticky;top:0;align-self:flex-start;max-height:calc(100vh - 140px);overflow:auto;box-sizing:border-box}
  :global(.tabs.sets){gap:4px 12px;margin-bottom:8px}
  .item{display:flex;justify-content:space-between;gap:8px;width:100%;min-height:40px;align-items:center;text-align:left;border:0;border-bottom:1px solid var(--rule);background:none;padding:4px 0;font-size:14px}
  .item.cur{font-weight:600;color:var(--accent)}
</style>
