<script>
  // Concept graph: drag or arrow-key nodes, two layout presets, progress per concept
  // Drawn without a library: nodes are buttons placed with left/top inside a "plane" div, and the
  // edges are one SVG underneath them. ui.pos holds every node's position; moving a node changes
  // ui.pos, and Svelte moves that node and recomputes the edge paths.
  import { concepts, practice as examples, examplesOf, conceptById, GROUP_COLOUR, SETS, rows } from '../lib/data.js';
  import { layout, ancestors, edgePath, planeSize, drawn, TRACK, NODE_W } from '../lib/logic/graph.js';
  import { conceptDone, conceptReady, actsFor, isDone } from '../lib/logic/acts.js';
  import { lessons } from '../lib/lessons/index.js';
  import { solved } from '../lib/logic/score.js';
  import { progress, ui, openConcept, openExample, placeOf, reducedMotion } from '../lib/state.svelte.js';

  // The chosen concept and everything it depends on; their nodes and edges are highlighted
  const path = $derived(ancestors(concepts, ui.node));
  // One SVG path per prerequisite; highlighted edges are sorted last so they draw on top
  const lines = drawn(concepts);
  const edges = $derived(lines.flatMap((c) => c.requires.map((r) => ({
    key: r + '>' + c.id, d: edgePath(ui.pos[r], ui.pos[c.id]), on: path.has(c.id) && path.has(r),
  }))).sort((a, b) => a.on - b.on));
  // Prerequisites in another track have no line on the plane, so the panel lists them
  const across = $derived(sel.requires.filter((r) => !lines.find((c) => c.id === sel.id).requires.includes(r)));
  // A title above each track's band, at the top left of its nodes, so it follows dragging and presets
  const TITLE = { 'Beyond agents': 'Track: MCP beyond agents (lesson 12)', 'Other protocols': 'Track: other protocols (lessons 13 to 15)', Production: 'Track: production and enterprise (lessons 16 to 19)' };
  const bands = $derived(Object.keys(TRACK).map((g) => {
    const at = concepts.filter((c) => c.group === g).map((c) => ui.pos[c.id]);
    return { g, x: Math.min(...at.map((p) => p[0])), y: Math.min(...at.map((p) => p[1])) - 26 };
  }));
  // The plane is drawn at its natural size, then scaled with a CSS transform
  const size = $derived(planeSize(ui.pos));
  // Fit the whole graph to the board's width, so every column is in view on small and large screens; dragging allows for it
  let boardW = $state(0);
  let winH = $state(900);
  // Scale k: fit the width, or the window height if that is tighter; at most 1.6, and never below 0.6 so
  // labels stay readable: a plane wider or taller than that scrolls inside the board
  const k = $derived(boardW ? Math.max(0.6, Math.min(1.6, (boardW - 2) / size[0], (winH - 220) / size[1])) : 1);
  const sel = $derived(conceptById[ui.node]);
  const mine = $derived(examplesOf(ui.node));
  // The recommended path is the order of concepts.json, which is the order the lessons teach the
  // concepts; tests check it matches the lessons and respects every prerequisite
  const step = $derived(concepts.findIndex((c) => c.id === ui.node));
  const prev = $derived(concepts[step - 1]), next = $derived(concepts[step + 1]);

  // Progress per concept is the lesson activities that practise it
  function status(id) {
    const l = actsFor(lessons, id);
    return 'Lesson ' + placeOf(id).lesson.n + '  ' + l.filter((a) => isDone(progress, a.id)).length + '/' + l.length;
  }
  const lessonFor = (id) => placeOf(id).lesson;

  // A drag only starts after 4 px of movement, so a plain click still selects the node
  let moved = false;
  // Nodes cannot be dragged past the top or left edge of the plane
  function place(id, x, y) { ui.pos[id] = [Math.max(0, x), Math.max(0, y)]; }
  // Dragging: listen on the window so the drag continues when the pointer leaves the node.
  // Pointer movement is divided by the current scale, so the node follows the pointer exactly.
  function grab(e, id) {
    const scale = e.currentTarget.getBoundingClientRect().width / NODE_W || 1;
    const x0 = e.clientX, y0 = e.clientY, [left, top] = ui.pos[id];
    moved = false;
    const move = (m) => {
      const dx = (m.clientX - x0) / scale, dy = (m.clientY - y0) / scale;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (moved) place(id, left + dx, top + dy);
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  // Arrow keys move the focused node 16 px, so the graph can be arranged without a mouse
  function nudge(e, id) {
    const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (!d) return;
    e.preventDefault();
    place(id, ui.pos[id][0] + d[0], ui.pos[id][1] + d[1]);
  }

  // Switching preset animates every node from where it is to its place in the new layout,
  // easing out over 450 ms (at once when the user asks for reduced motion)
  let frame;
  // The board's visible size, in plane pixels at scale 1: what the layout packs the blocks into
  const box = () => [Math.max(600, boardW - 2), Math.max(400, winH - 220)];
  // Either button discards any dragging and lays every node out again for the current board size
  function arrange(down) {
    ui.down = down;
    const from = $state.snapshot(ui.pos), to = layout(concepts, down, rows, box()), start = performance.now();
    const ms = reducedMotion() ? 1 : 450;
    cancelAnimationFrame(frame);
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms), k = 1 - Math.pow(1 - t, 3);
      ui.pos = Object.fromEntries(Object.keys(to).map((id) => [id, [0, 1].map((i) => from[id][i] + (to[id][i] - from[id][i]) * k)]));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  // The first time the board has a size, fit the layout to it; later only the buttons change it
  $effect(() => {
    if (boardW && !ui.fitted) { ui.fitted = true; ui.pos = layout(concepts, ui.down, rows, box()); }
  });
  // Stop an animation that is still running when the screen closes
  $effect(() => () => cancelAnimationFrame(frame));
</script>

<svelte:window bind:innerHeight={winH} />
<div class="wrap">
  <div class="main">
    <div class="tools small mute">
      <button class="ghost" aria-pressed={!ui.down} onclick={() => arrange(false)}>Left to right</button>
      <button class="ghost" aria-pressed={ui.down} onclick={() => arrange(true)}>Top to bottom</button>
      {#each Object.entries(GROUP_COLOUR) as [name, c]}
        <span class="key"><span class="dot" style:background="var(--{c})"></span>{name}</span>
      {/each}
    </div>
    <div class="board" bind:clientWidth={boardW}>
      <div style:width="{size[0] * k}px" style:height="{size[1] * k}px">
      <div class="plane" style:width="{size[0]}px" style:height="{size[1]}px" style:transform="scale({k})">
        {#each bands as b (b.g)}<div class="band mute" style:left="{b.x}px" style:top="{b.y}px">{TITLE[b.g]}</div>{/each}
        <svg width="100%" height="100%" aria-hidden="true">
          {#each edges as e (e.key)}
            <path d={e.d} class={{ on: e.on }}></path>
          {/each}
        </svg>
        {#each concepts as c, i (c.id)}
          <button class={['node', { sel: c.id === ui.node, done: conceptDone(progress, lessons, c.id), ready: conceptReady(progress, lessons, c), path: path.has(c.id) }]}
            style:left="{ui.pos[c.id][0]}px" style:top="{ui.pos[c.id][1]}px" style:--g="var(--{GROUP_COLOUR[c.group]})"
            aria-pressed={c.id === ui.node} aria-label="Step {i + 1}: {c.title}, {status(c.id)}"
            onpointerdown={(e) => grab(e, c.id)} onkeydown={(e) => nudge(e, c.id)}
            onclick={() => { if (!moved) ui.node = c.id; }}>
            <span class="step mono" aria-hidden="true">{i + 1}</span>
            <span class="title">{c.title}</span>
            <span class="mono status">{status(c.id)}</span>
          </button>
        {/each}
      </div>
      </div>
    </div>
  </div>

  <aside>
    <div class="small mute mono">Step {step + 1} of {concepts.length}</div>
    <h1>{sel.title}</h1>
    <p class="lead">{sel.use}</p>
    <button class="primary wide" onclick={() => openConcept(ui.node)}>Open lesson {lessonFor(ui.node).n}: {lessonFor(ui.node).title}</button>
    {#each sel.facts as f}<p class="fact">{f}</p>{/each}
    {#if across.length}
      <div class="label">Builds on, from other tracks</div>
      {#each across as r}<button class="link" onclick={() => (ui.node = r)}>{conceptById[r].title}</button>{/each}
    {/if}
    <div class="pathnav small">
      {#if prev}<button class="link" onclick={() => (ui.node = prev.id)}>Previous: {step}. {prev.title}</button>{/if}
      {#if next}<button class="link" onclick={() => (ui.node = next.id)}>Next: {step + 2}. {next.title}</button>{/if}
    </div>
    {#if mine.length}
      <div class="label">Practice with examples</div>
      {#each mine as x}
        <button class="link" onclick={() => openExample(x.id)}>{x.title}{solved(progress.tried[x.id]) ? ' (solved)' : ''}</button>
      {/each}
    {/if}
    <div class="label rule">Questions solved</div>
    {#each SETS as [id, name]}
      <div class="row"><span>{name}</span><span class="mono small">{examples.filter((x) => x.set === id && solved(progress.tried[x.id])).length} of {examples.filter((x) => x.set === id).length}</span></div>
    {/each}
    <p class="small mute">Progress is held in this tab and resets on reload.</p>
  </aside>
</div>

<style>
  .wrap{display:flex;flex-wrap:wrap;gap:32px;padding:32px}
  .main{flex:999 1 820px;min-width:0}
  .tools{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;margin-bottom:8px}
  .key{display:flex;align-items:center;gap:6px}
  .tools .ghost[aria-pressed="true"]{border-color:var(--accent);color:var(--ink);font-weight:600}
  .dot{width:10px;height:10px;border-radius:2px}
  .board{overflow:auto;border:1px solid var(--rule);border-radius:6px;max-height:calc(100vh - 200px);background:radial-gradient(var(--rule) 1px,transparent 1px) 0 0/20px 20px}
  .plane{position:relative;transform-origin:0 0}
  .band{position:absolute;white-space:nowrap;font-size:20px;font-weight:600}
  svg{position:absolute;left:0;top:0}
  path{fill:none;stroke:var(--line);stroke-width:1}
  path.on{stroke:var(--accent);stroke-width:2;stroke-dasharray:8 2;animation:flow 1.2s linear infinite}
  .node{position:absolute;box-sizing:border-box;width:148px;height:60px;padding:4px 8px 4px 12px;text-align:left;border-radius:6px;cursor:grab;touch-action:none;user-select:none;color:var(--ink);background:var(--bg);border:1px solid var(--line);box-shadow:inset 4px 0 0 var(--g)}
  .node.path{border-color:var(--accent)}
  .node.done{background:var(--panel)}
  .node.sel{background:var(--soft)}
  .node.ready{border:2px solid var(--ink)}
  .step{position:absolute;top:3px;right:6px;font-size:10px;line-height:1;color:var(--mute);opacity:.8}
  .node .title{padding-right:14px}
  .pathnav{margin-top:12px}
  .pathnav .link{min-height:36px;font-size:14px}
  .title{display:block;font-weight:600;font-size:14px;line-height:1.25}
  .status{display:block;font-size:10.5px;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--mute)}
  aside{position:sticky;top:0;align-self:flex-start;flex:1 1 300px;border-left:1px solid var(--rule);padding-left:24px}
  aside h1{font-size:28px;margin:0 0 8px}
  .wide{width:100%;margin-bottom:12px}
  .label{margin-top:20px;font-weight:600}
  .label.rule{margin-top:28px;border-bottom:1px solid var(--ink);padding-bottom:6px}
  .link{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--rule);padding:0;min-height:44px;font-size:15px;color:var(--accent)}
</style>
