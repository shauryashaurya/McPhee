<script>
  // Tab row: one tab in the Tab order, arrow keys, Home and End move between tabs and select
  let { items, value, pick, label, panel = null, prefix = null, cls = '' } = $props();
  const auto = $props.id();
  const uid = $derived(prefix || auto);
  let row;

  function key(e, i) {
    const n = items.length;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1 + n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const j = to % n;
    pick(items[j][0]);
    row.querySelectorAll('[role="tab"]')[j].focus();
  }
</script>

<div class={['tabs', cls]} role="tablist" aria-label={label} bind:this={row}>
  {#each items as [id, name], i}
    <button class="tab" role="tab" id={uid + '-' + id} aria-selected={value === id} aria-controls={panel}
      tabindex={value === id ? 0 : -1} onclick={() => pick(id)} onkeydown={(e) => key(e, i)}>{name}</button>
  {/each}
</div>
