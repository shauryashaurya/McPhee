// The lessons: eleven on MCP itself, then three tracks (beyond agents, other protocols, production). Each chapter is split into its sections; after a section's text come its
// activities in teaching order: recognise, read real traffic, watch the flow, explore, apply, judge
import l01 from './l01.js';
import l02 from './l02.js';
import l03 from './l03.js';
import l04 from './l04.js';
import l05 from './l05.js';
import l06 from './l06.js';
import l07 from './l07.js';
import l08 from './l08.js';
import l09 from './l09.js';
import l10 from './l10.js';
import l11 from './l11.js';
import l12 from './l12.js';
import l13 from './l13.js';
import l14 from './l14.js';
import l15 from './l15.js';
import l16 from './l16.js';
import l17 from './l17.js';
import l18 from './l18.js';
import l19 from './l19.js';
import { sectionOf } from './md.js';
import { stations } from '../data.js';

const files = import.meta.glob('../../../tutorial/[0-9][0-9]-*.md', { query: '?raw', import: 'default', eager: true });
const chapters = Object.keys(files).sort().map((k) => files[k]);

// Lower ranks come first within a section
export const RANK = { assign: 0, order: 0, predict: 1, debug: 1, flow: 2, lab: 3, hands: 3, fix: 4, code: 4, build: 5, choice: 6 };

// A chapter as sections: the text before the first "## " heading, then one section per heading
export function split(md) {
  const parts = md.split(/\n(?=## )/);
  return parts.map((text, i) => {
    const head = i ? /^## (.*)/.exec(text)[1] : '';
    return { key: i ? sectionOf(head) : 'intro', title: head || 'Introduction', text };
  });
}

const flowed = new Set();
const raw = [l01, l02, l03, l04, l05, l06, l07, l08, l09, l10, l11, l12, l13, l14, l15, l16, l17, l18, l19];

export const lessons = raw.map((l, n) => {
  const id = 'l' + (n + 1);
  const sections = split(chapters[n]);
  const at = (key) => sections.findIndex((s) => s.key === key);
  const acts = [...l.acts].sort((a, b) => at(a.section) - at(b.section) || RANK[a.type] - RANK[b.type])
    .map((a, j) => ({ ...a, id: `${id}.${j + 1}`, lesson: id }));
  // One flow diagram per concept, at the first section whose activity is mainly about it
  const flows = [];
  for (const a of acts) {
    const c = a.concepts[0];
    // Check lessons repeat earlier concepts and get no flows
    if (flowed.has(c) || !stations[c] || l.noFlows) continue;
    flowed.add(c);
    // After any prediction on the same recording, so the flow does not give the answer away
    const spoil = acts.filter((x) => x.ref?.id === c).map((x) => x.section).sort((p, q) => at(q) - at(p))[0];
    const section = spoil && at(spoil) > at(a.section) ? spoil : a.section;
    flows.push({ type: 'flow', concept: c, section, id: `${id}.flow.${c}` });
  }
  const items = [...acts, ...flows].sort((a, b) => at(a.section) - at(b.section) || RANK[a.type] - RANK[b.type]);
  return {
    track: 'MCP', ...l, id, n: n + 1, chapter: chapters[n], acts,
    sections: sections.map((s) => ({ ...s, items: items.filter((x) => x.section === s.key) })),
  };
});

export const lessonById = Object.fromEntries(lessons.map((l) => [l.id, l]));
export const allActs = lessons.flatMap((l) => l.acts);
// The concepts in the order lessons first practise them as the main concept of an activity
export const conceptOrder = [...new Set([...allActs.map((a) => a.concepts[0]), ...allActs.flatMap((a) => a.concepts)])];
