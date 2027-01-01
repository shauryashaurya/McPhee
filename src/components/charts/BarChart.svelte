<script>
  // Horizontal bars from 0 to 100%, one per row, with an optional marker line; hover a row for details.
  // Each bar is labelled for screen readers; the page gives the same numbers in a table
  // rows: [{ label, value (0 to 1), tip: [lines] }]
  let { rows, mark = null, markLabel = '', label } = $props();
  let w = $state(600);
  let hover = $state(-1);
  const LABEL = 230, RIGHT = 56, ROW = 30, BAR = 14, TOP = 22;
  const plot = $derived(Math.max(120, w - LABEL - RIGHT));
  const x = (v) => LABEL + v * plot;
  const pct = (v) => Math.round(v * 100) + '%';
  const h = $derived(TOP + rows.length * ROW + 8);
  // Each row is ROW tall: the whole row is the hit target, the bar sits in its middle
  const barY = (i) => TOP + i * ROW + (ROW - BAR) / 2;
  // Grid lines at 0, 50 and 100 percent stay light, behind the bars
  // A bar with its data end rounded by 4 px and its baseline end square
  const bar = (v, y) => {
    const len = Math.max(0, v * plot), r = Math.min(4, len / 2, BAR / 2);
    return `M${LABEL} ${y}h${len - r}a${r} ${r} 0 0 1 ${r} ${r}v${BAR - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(len - r)}z`;
  };
</script>

<div class="chart" bind:clientWidth={w}>
  <svg width={w} height={h} role="group" aria-label={label}>
    {#each [0, 0.5, 1] as g}
      <line x1={x(g)} x2={x(g)} y1={TOP - 6} y2={h - 8} class="grid" />
      <text x={x(g)} y={TOP - 10} class="axis" text-anchor="middle">{pct(g)}</text>
    {/each}
    {#if mark !== null}
      <line x1={x(mark)} x2={x(mark)} y1={TOP - 6} y2={h - 8} class="ref" />
    {/if}
    {#each rows as r, i}
      <g class={['row', { on: hover === i }]} role="img" aria-label="{r.label}: {pct(r.value)}"
        onmouseenter={() => (hover = i)} onmouseleave={() => (hover = -1)}>
        <rect x="0" y={TOP + i * ROW} width={w} height={ROW} class="hit" />
        <text x={LABEL - 10} y={barY(i) + BAR / 2 + 4} text-anchor="end" class="name">{r.label}</text>
        <path d={bar(r.value, barY(i))} class="bar" />
        <text x={x(r.value) + 6} y={barY(i) + BAR / 2 + 4} class="val">{pct(r.value)}</text>
      </g>
    {/each}
  </svg>
  {#if markLabel && mark !== null}<div class="small mute key">Dashed line: {markLabel}</div>{/if}
  {#if hover >= 0}
    <div class="tip small" style:top="{TOP + hover * ROW + ROW}px" style:left="{Math.min(x(rows[hover].value), w - 260)}px" role="status">
      <strong>{rows[hover].label}</strong>
      {#each rows[hover].tip as t}<div>{t}</div>{/each}
    </div>
  {/if}
</div>

<style>
  .chart{position:relative;width:100%}
  svg{display:block;overflow:visible}
  .grid{stroke:var(--rule);stroke-width:1}
  .ref{stroke:var(--mute);stroke-width:1;stroke-dasharray:4 3}
  .axis{fill:var(--mute);font-size:11px}
  .name{fill:var(--ink);font-size:13px}
  .val{fill:var(--ink);font-size:12px;font-family:'IBM Plex Mono',monospace}
  .bar{fill:var(--mark)}
  .hit{fill:transparent}
  .row.on .hit{fill:var(--soft);opacity:.5}
    .key{margin-top:2px}
  .tip{position:absolute;z-index:2;width:250px;padding:8px 10px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.2);pointer-events:none}
</style>
