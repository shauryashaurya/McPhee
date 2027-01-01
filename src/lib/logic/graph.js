// Concept graph geometry: node positions, edges and the path to a concept
// No graph library is used. Each concept has a column (its depth in the prerequisite chain, set in
// concepts.json) and a row (found by arrangeRows below and saved in data/layout.json). From those,
// place() gives every node a pixel position; Graph.svelte draws nodes as absolutely positioned
// buttons and edges as SVG cubic Bezier paths from edgePath().

// Node size in pixels; Graph.svelte's CSS uses the same numbers
export const NODE_W = 148;
export const NODE_H = 60;
import { rng } from './random.js';

// Pixel position of every node. Left to right: columns run across, rows down.
// Top to bottom (down = true): the same grid turned on its side, so columns run down the page.
function place(concepts, rows, down) {
  return Object.fromEntries(concepts.map((c) => [c.id, down ? [16 + rows[c.id] * 168, 16 + c.column * 118] : [12 + c.column * 164, 24 + rows[c.id] * 100]]));
}

// Edges through nodes cost most, then crossings, then edge length
// A layout is scored in both presets, because the same rows are used for both
export function cost(concepts, rows) {
  let total = 0;
  // The left-to-right preset opens first, so it counts most
  for (const [down, w] of [[false, 3], [true, 1]]) {
    const { through, crossings } = clutter(concepts, place(concepts, rows, down));
    total += w * (100 * through + 10 * crossings);
  }
  // Prefer a concept to sit near the rows of what it requires, so edges stay short
  for (const c of concepts) for (const r of c.requires) total += Math.abs(rows[c.id] - rows[r]);
  return total;
}

// Half-row slots a node may move to, with a row and a half to spare in the fullest column
function slots(concepts) {
  const most = Math.max(...Object.values(Object.groupBy(concepts, (c) => c.column)).map((l) => l.length));
  return Array.from({ length: 2 * Math.max(4.5, most + 1.5) + 1 }, (_, i) => i / 2);
}

// The data's rows, nudged down where two concepts in a column would overlap
function legal(concepts) {
  const rows = {};
  for (const col of Object.values(Object.groupBy(concepts, (c) => c.column))) {
    let next = -Infinity;
    for (const c of [...col].sort((a, b) => a.row - b.row)) { rows[c.id] = Math.max(c.row, next); next = rows[c.id] + 1; }
  }
  return rows;
}
// Rows per concept that keep the drawing clear, found by a seeded local search from the data's rows.
// This is simulated annealing: move one random node to a random slot, keep the move if the layout
// scores better, and early on sometimes keep a worse one too, so the search can leave a local best.
// record/layout.mjs runs it for 16 seeds and saves the best rows; the app never runs it.
export function arrangeRows(concepts, seed = 1, steps = 1500) {
  const rand = rng(seed);
  const SLOTS = slots(concepts);
  let rows = legal(concepts), now = cost(concepts, rows);
  let best = rows, low = now;
  for (let i = 0; i < steps; i++) {
    const c = concepts[Math.floor(rand() * concepts.length)], to = SLOTS[Math.floor(rand() * SLOTS.length)];
    const next = { ...rows, [c.id]: to };
    // Moving onto a neighbour swaps the two; any other clash in the column rejects the move
    const other = concepts.find((o) => o.id !== c.id && o.column === c.column && Math.abs(next[o.id] - to) < 1);
    if (other) next[other.id] = rows[c.id];
    const col = concepts.filter((o) => o.column === c.column);
    if (col.some((a) => col.some((b) => a.id < b.id && Math.abs(next[a.id] - next[b.id]) < 1))) continue;
    // heat falls to zero over the run, so worse moves become ever less likely to be kept
    const n = cost(concepts, next), heat = 20 * (1 - i / steps);
    if (n <= now || rand() < Math.exp((now - n) / Math.max(heat, 1e-9))) { rows = next; now = n; }
    if (now < low) { best = rows; low = now; }
  }
  // Shift every row up so the top node sits in row 0
  const top = Math.min(...Object.values(best));
  return Object.fromEntries(Object.entries(best).map(([id, r]) => [id, r - top]));
}

// Positions for a preset; rows default to the ones in the data
// The layout shown: the core graph and each track are separate blocks, each keeping its own columns
// and rows, packed to fill a board of size box = [width, height] (pixels) at the largest scale
export function layout(concepts, down, rows, box = [1600, 900]) {
  const r = rows || Object.fromEntries(concepts.map((c) => [c.id, c.row]));
  return pack(blocks(concepts, r, down), box);
}

// Space between blocks, and room above a track block for its title
const GAP = 56, TITLE = 34, MARGIN = 16;

// One block per track: positions relative to the block's top left corner, and its size
function blocks(concepts, rows, down) {
  const groups = Object.groupBy(concepts, trackOf);
  return ['core', ...Object.values(TRACK)].filter((t) => groups[t]).map((t) => {
    const cs = groups[t], top = t === 'core' ? 0 : TITLE;
    const c0 = Math.min(...cs.map((c) => c.column)), r0 = Math.min(...cs.map((c) => rows[c.id]));
    // The same spacing as place(): columns across and rows down, or the other way round
    const local = Object.fromEntries(cs.map((c) => {
      const col = c.column - c0, row = rows[c.id] - r0;
      return [c.id, down ? [row * 168, top + col * 118] : [col * 164, top + row * 100]];
    }));
    const at = Object.values(local);
    return { local, w: Math.max(...at.map((p) => p[0])) + NODE_W, h: Math.max(...at.map((p) => p[1])) + NODE_H };
  });
}

// Every order of the blocks that keeps the core first
const orders = ([first, ...rest]) => (rest.length ? rest.flatMap((b, i) => orders([b, ...rest.filter((_, j) => j !== i)]).map((o) => [first, ...o])) : [[first]]);

// For each order, try every way of cutting the blocks into groups: each group is a stack, and the
// stacks sit side by side (or each group is a row, and the rows sit one above the other). Keep the
// arrangement whose bounding box fits the board at the largest scale; on a tie, the smaller area
function pack(blocks, [W, H]) {
  let best = null;
  for (const bs of orders(blocks))
  for (let mask = 0; mask < 1 << (bs.length - 1); mask++) {
    const groups = [[bs[0]]];
    for (let i = 1; i < bs.length; i++) (mask >> (i - 1)) & 1 ? groups.push([bs[i]]) : groups.at(-1).push(bs[i]);
    for (const across of [true, false]) {
      const pos = {};
      let outer = 0, inner = 0;
      for (const g of groups) {
        let along = 0, wide = 0;
        for (const b of g) {
          const [x, y] = across ? [outer, along] : [along, outer];
          for (const [id, [lx, ly]] of Object.entries(b.local)) pos[id] = [MARGIN + x + lx, MARGIN + y + ly];
          along += (across ? b.h : b.w) + GAP;
          wide = Math.max(wide, across ? b.w : b.h);
        }
        inner = Math.max(inner, along - GAP);
        outer += wide + GAP;
      }
      const [w, h] = across ? [outer - GAP, inner] : [inner, outer - GAP];
      const k = Math.min(W / (w + 2 * MARGIN), H / (h + 2 * MARGIN)), area = w * h;
      if (!best || k > best.k + 1e-9 || (Math.abs(k - best.k) < 1e-9 && area < best.area)) best = { k, area, pos };
    }
  }
  return best.pos;
}

// The concept and everything it requires, directly or not
export function ancestors(concepts, id) {
  const by = Object.fromEntries(concepts.map((c) => [c.id, c]));
  const out = new Set();
  const walk = (n) => { if (out.has(n)) return; out.add(n); by[n].requires.forEach(walk); };
  walk(id);
  return out;
}

// Control points of the curve from prerequisite a to dependant b; a and b are top-left corners
export function edgeCurve([ax, ay], [bx, by]) {
  const hw = NODE_W / 2, hh = NODE_H / 2, dx = bx - ax, dy = by - ay;
  // Nodes in different columns: leave from the side of a, enter the facing side of b, bending halfway across
  if (Math.abs(dx) > 150) {
    const k = dx > 0 ? 1 : -1, x1 = ax + hw + hw * k, y1 = ay + hh, x2 = bx + hw - hw * k, y2 = by + hh, m = (x1 + x2) / 2;
    return { k, side: true, p: [[x1, y1], [m, y1], [m, y2], [x2, y2]] };
  }
  // Nodes stacked in the same column: leave from the bottom or top edge instead
  const k = dy > 0 ? 1 : -1, x1 = ax + hw, y1 = ay + hh + hh * k, x2 = bx + hw, y2 = by + hh - hh * k, m = (y1 + y2) / 2;
  return { k, side: false, p: [[x1, y1], [x1, m], [x2, m], [x2, y2]] };
}

// A curve from prerequisite a to dependant b, ending in an arrow head
export function edgePath(a, b) {
  const { k, side, p } = edgeCurve(a, b), [[x1, y1], c1, c2, [x2, y2]] = p;
  // Two short strokes at the end form the arrow head, pointing the way the curve travels
  const head = side ? `l${-7 * k} -4 m${7 * k} 4 l${-7 * k} 4` : `l-4 ${-7 * k} m4 ${7 * k} l4 ${-7 * k}`;
  return `M${x1} ${y1} C${c1.join(' ')} ${c2.join(' ')} ${x2} ${y2} ${head}`;
}

// Points along an edge, for overlap checks: the cubic Bezier formula at n + 1 even steps of t
function sample(a, b, n = 16) {
  const [p0, p1, p2, p3] = edgeCurve(a, b).p;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [0, 1].map((j) => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]);
  });
}

// Whether segment p-q crosses segment r-s: each segment's ends lie on opposite sides of the other
function cross(p, q, r, s) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return d(p, q, r) * d(p, q, s) < 0 && d(r, s, p) * d(r, s, q) < 0;
}

// How cluttered a layout is: edges drawn through a node, and edge pairs that cross
export function clutter(concepts, pos) {
  const edges = concepts.flatMap((c) => c.requires.map((r) => ({ a: r, b: c.id, pts: sample(pos[r], pos[c.id]) })));
  for (const e of edges) {
    const xs = e.pts.map((q) => q[0]), ys = e.pts.map((q) => q[1]);
    e.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  let through = 0, crossings = 0;
  // An edge counts as through a node when any sampled point lands inside it, with 4 px to spare
  for (const e of edges) {
    for (const c of concepts) {
      if (c.id === e.a || c.id === e.b) continue;
      const [x, y] = pos[c.id];
      if (e.pts.some(([px, py]) => px > x - 4 && px < x + NODE_W + 4 && py > y - 4 && py < y + NODE_H + 4)) through++;
    }
  }
  // Every pair of edges is tested once; edges that share a node meet there and do not count
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const e = edges[i], f = edges[j];
      if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
      // Cheap test first: edges whose bounding boxes do not overlap cannot cross
      if (e.box[0] > f.box[2] || f.box[0] > e.box[2] || e.box[1] > f.box[3] || f.box[1] > e.box[3]) continue;
      let hit = false;
      for (let m = 0; m < e.pts.length - 1 && !hit; m++) {
        for (let n = 0; n < f.pts.length - 1 && !hit; n++) hit = cross(e.pts[m], e.pts[m + 1], f.pts[n], f.pts[n + 1]);
      }
      if (hit) crossings++;
    }
  }
  return { through, crossings };
}

// Width and height of the drawing: the furthest node plus its size and a margin
export function planeSize(pos) {
  const p = Object.values(pos);
  return [Math.max(...p.map((q) => q[0])) + NODE_W + 32, Math.max(...p.map((q) => q[1])) + NODE_H + 30];
}

// Lessons 1 to 11 form the core track; lessons 12 to 19 add three tracks drawn as separate bands below it
export const TRACK = { 'Beyond agents': 'beyond', 'Other protocols': 'protocols', Production: 'production' };
const trackOf = (c) => TRACK[c.group] ?? 'core';
// A line from the core down to a track would run through every node beside it, so only prerequisites
// inside the same track are drawn; the others are kept in the data and listed beside the graph
export function drawn(concepts) {
  const by = Object.fromEntries(concepts.map((c) => [c.id, c]));
  return concepts.map((c) => ({ ...c, requires: c.requires.filter((r) => trackOf(by[r]) === trackOf(c)) }));
}
