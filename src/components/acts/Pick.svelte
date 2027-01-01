<script>
  // Options to pick from, one or several; checking explains each picked option, and all of them once right
  import { checkChoice } from '../../lib/logic/acts.js';
  import { mixed } from '../../lib/lessons/view.js';
  import { ui } from '../../lib/state.svelte.js';

  let { options, prompt, key, oncheck, done = false } = $props();
  const shown = $derived(mixed(options, ui.seed, key));
  const many = $derived(options.filter((o) => o.right).length);
  let picked = $state([]);
  let checked = $state(false);
  let right = $state(false);
  $effect(() => { if (done && !checked) { picked = options.map((o, i) => (o.right ? i : -1)).filter((i) => i >= 0); checked = right = true; } });

  function toggle(i) {
    if (right) return;
    checked = false;
    picked = many > 1 ? (picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i]) : [i];
  }
  function check() {
    checked = true;
    right = checkChoice(options, picked);
    oncheck?.(right);
  }
  const cls = (o) => (!checked || !picked.includes(o.i) ? '' : o.right ? 'right' : 'wrong');
</script>

<p class="q">{prompt}{#if many > 1}<span class="mute"> Pick {many}.</span>{/if}</p>
{#each shown as o}
  <button class={['option', cls(o)]} aria-pressed={picked.includes(o.i)} onclick={() => toggle(o.i)}>
    {o.text}
    {#if checked && (picked.includes(o.i) || right)}<span class="why small">{o.right ? 'Right. ' : 'No. '}{o.why}</span>{/if}
  </button>
{/each}
{#if !right}
  <button class="primary go" disabled={!picked.length} onclick={check}>Check</button>
  {#if checked}<span class="no small" role="status">{many > 1 && picked.length !== many ? 'Pick ' + many + ' options.' : 'Not yet. Read the notes and try again.'}</span>{/if}
{/if}

<style>
  .q{margin:12px 0 4px;font-weight:600}
  .why{display:block;margin-top:4px;color:var(--mute)}
  .option[aria-pressed="true"]:not(.right):not(.wrong){border-color:var(--accent)}
  .go{margin:12px 12px 0 0}
</style>
