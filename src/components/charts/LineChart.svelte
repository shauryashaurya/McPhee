<script>
  // Keyboard users move between points with the arrow keys, as a slider over the checks
  // A chance from 0 to 100% after each observation, starting from the prior; filled markers are right
  // answers, hollow ones wrong; hover anywhere for the nearest point
  // points: [{ value, ok, tip: [lines] }]; the first point is the starting value and has no ok
  let { points, mark = null, markLabel = '', label } = $props();
  let w = $state(600);
  let hover = $state(-1);
  const H = 240, L = 44, R = 16, T = 14, B = 30;
  const x = $derived((i) => L + (points.length < 2 ? 0 : (i / (points.length - 1)) * (w - L - R)));
  const y = (v) => T + (1 - v) * (H - T - B);
  const line = $derived(points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.value)).join(''));
  const pct = (v) => Math.round(v * 100) + '%';
  // The nearest point to the pointer, by x only, so the whole plot is a hit target
  function near(e) {
    const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    hover = best;
  }
  function key(e) {
    if (e.key === 'ArrowRight') hover = Math.min(points.length - 1, hover + 1);
    else if (e.key === 'ArrowLeft') hover = Math.max(0, hover - 1);
    else return;
    e.preventDefault();
  }
</script>

<div class="chart" bind:clientWidth={w}>
  <svg width={w} height={H} role="slider" aria-label={label} tabindex="0" aria-valuemin="0" aria-valuemax={points.length - 1}
    aria-valuenow={Math.max(0, hover)} aria-valuetext={points[Math.max(0, hover)].tip.join('. ') + ', ' + pct(points[Math.max(0, hover)].value)}
    onmousemove={near} onmouseleave={() => (hover = -1)} onkeydown={key} onfocus={() => (hover = Math.max(0, hover))} onblur={() => (hover = -1)}>
    {#each [0, 0.5, 1] as g}
      <line x1={L} x2={w - R} y1={y(g)} y2={y(g)} class="grid" />
      <text x={L - 8} y={y(g) + 4} text-anchor="end" class="axis">{pct(g)}</text>
    {/each}
    {#if mark !== null}
      <line x1={L} x2={w - R} y1={y(mark)} y2={y(mark)} class="ref" />
      <text x={w - R} y={y(mark) - 6} text-anchor="end" class="axis">{markLabel}</text>
    {/if}
    <text x={L} y={H - 8} class="axis">start</text>
    {#if points.length > 1}<text x={w - R} y={H - 8} text-anchor="end" class="axis">check {points.length - 1}</text>{/if}
    {#if hover >= 0}<line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} class="cross" />{/if}
    <path d={line} class="line" />
    {#each points as p, i}
      {#if i}
        <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4.5} class={['dot', p.ok ? 'right' : 'wrong']} />
      {:else}
        <circle cx={x(0)} cy={y(p.value)} r="3" class="start" />
      {/if}
    {/each}
  </svg>
  <div class="small mute key"><span class="k right"></span> right answer <span class="k wrong"></span> wrong answer</div>
  {#if hover >= 0}
    <div class="tip small" style:left="{Math.min(Math.max(0, x(hover) - 120), w - 250)}px" style:top="{y(points[hover].value) + 14}px" role="status">
      <strong>{pct(points[hover].value)}</strong>
      {#each points[hover].tip as t}<div>{t}</div>{/each}
    </div>
  {/if}
</div>

<style>
  .chart{position:relative;width:100%}
  svg{display:block;overflow:visible}
  svg:focus{outline:none}
  svg:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
  .grid{stroke:var(--rule);stroke-width:1}
  .ref{stroke:var(--mute);stroke-width:1;stroke-dasharray:4 3}
  .cross{stroke:var(--mute);stroke-width:1}
  .axis{fill:var(--mute);font-size:11px}
  .line{fill:none;stroke:var(--mark);stroke-width:2;stroke-linejoin:round}
  .dot{stroke-width:2}
  .dot.right{fill:var(--mark);stroke:var(--bg)}
  .dot.wrong{fill:var(--bg);stroke:var(--mark)}
  .start{fill:var(--mute)}
  .key{display:flex;gap:6px;align-items:center;margin-top:4px}
  .k{display:inline-block;width:10px;height:10px;border-radius:50%;border:2px solid var(--mark);margin-left:8px}
  .k.right{background:var(--mark)}
  .k.wrong{background:var(--bg)}
  .tip{position:absolute;z-index:2;width:240px;padding:8px 10px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.2);pointer-events:none}
</style>
