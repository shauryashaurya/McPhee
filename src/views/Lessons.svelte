<script>
  // One lesson as a single path: each section's text, then its flow diagram and activities in place
  import { untrack } from 'svelte';
  import { lessons, lessonById } from '../lib/lessons/index.js';
  import { render } from '../lib/lessons/md.js';
  import { KIND } from '../lib/lessons/view.js';
  import { actPoints, lessonCount } from '../lib/logic/acts.js';
  import { build, conceptById } from '../lib/data.js';
  import { ui, progress, record, openLesson } from '../lib/state.svelte.js';
  import Assign from '../components/acts/Assign.svelte';
  import Order from '../components/acts/Order.svelte';
  import Choice from '../components/acts/Choice.svelte';
  import Predict from '../components/acts/Predict.svelte';
  import Debug from '../components/acts/Debug.svelte';
  import Lab from '../components/acts/Lab.svelte';
  import Fix from '../components/acts/Fix.svelte';
  import Code from '../components/acts/Code.svelte';
  import Flow from '../components/acts/Flow.svelte';
  import HandsOn from '../components/HandsOn.svelte';
  import Build from './Build.svelte';

  const lesson = $derived(lessonById[ui.lesson]);
  const html = $derived(lesson.sections.map((s) => render(s.text)));

  // Hands-on and build activities keep their own progress; mirror it here
  $effect(() => {
    for (const a of lesson.acts) {
      if (a.type === 'hands' && progress.hands[a.kind]) record(a.id, true);
      if (a.type === 'build' && ['py', 'ts'].some((l) => build.steps.every((s) => progress.steps[s.id + ':' + l]))) record(a.id, true);
    }
  });

  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // Links inside the text: another chapter opens its lesson; an anchor scrolls this one
  function follow(e) {
    const a = e.target.closest('a[data-lesson], a[data-anchor]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.lesson && a.dataset.lesson !== ui.lesson) openLesson(a.dataset.lesson, a.dataset.anchor);
    else if (a.dataset.anchor) go(a.dataset.anchor);
  }
  // When a lesson opens, go to the element it was opened for, or to the top
  $effect(() => {
    void ui.lesson;
    const target = untrack(() => ui.anchor);
    requestAnimationFrame(() => {
      const el = target && document.getElementById(target);
      if (el) el.scrollIntoView({ block: 'start' });
      else document.querySelector('main')?.scrollTo(0, 0);
      ui.anchor = '';
    });
  });
  const done = (x) => x.type !== 'flow' && !!progress.acts[x.id]?.done;
  const counted = (s) => s.items.filter((x) => x.type !== 'flow');
  const sectionDone = (s) => counted(s).length > 0 && counted(s).every(done);
  const heading = (s) => (s.key === 'intro' ? 'Start' : s.title);
  // The core lessons, then three tracks that build on them
  const TRACKS = [['MCP', 'MCP itself'], ['Beyond agents', 'MCP beyond agents'], ['Other protocols', 'Other protocols'], ['Production', 'Production and enterprise']];
  const label = (x) => (x.type === 'flow' ? 'Watch: ' + conceptById[x.concept].title : x.title);
</script>

<div class="lesson">
  <nav class="rail" aria-label="This lesson">
    <label class="small mute" for="lesson">Lesson {lesson.n} of {lessons.length}</label>
    <select id="lesson" value={ui.lesson} onchange={(e) => openLesson(e.currentTarget.value)}>
      {#each TRACKS as [track, name]}
        <optgroup label={name}>
          {#each lessons.filter((l) => l.track === track) as l}<option value={l.id}>{l.n}. {l.title}</option>{/each}
        </optgroup>
      {/each}
    </select>
    <div class="meter"><span style:width="{(100 * lessonCount(progress, lesson)) / lesson.acts.length}%"></span></div>
    <p class="small mute count">{lessonCount(progress, lesson)} of {lesson.acts.length} activities done</p>
    <ol>
      {#each lesson.sections.filter((s) => s.items.length || s.key === 'intro') as s (s.key)}
        <li>
          <button class={['sec', { done: sectionDone(s) }]} onclick={() => go('sec-' + s.key)}>{heading(s)}</button>
          {#each s.items as x (x.id)}
            <button class={['item small', { done: done(x) }]} onclick={() => go('act-' + x.id)}>{label(x)}{done(x) ? ' (done)' : ''}</button>
          {/each}
        </li>
      {/each}
    </ol>
    <div class="pager">
      {#if lesson.n > 1}<button class="ghost" onclick={() => openLesson('l' + (lesson.n - 1))}>Previous lesson</button>{/if}
      {#if lesson.n < lessons.length}<button class="ghost" onclick={() => openLesson('l' + (lesson.n + 1))}>Next lesson</button>{/if}
    </div>
  </nav>

  <!-- Links in the text are real links, so keyboards reach them; this only routes their clicks -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <article class="read" onclick={follow}>
    {#each lesson.sections as s, i (s.key)}
      <section id={'sec-' + s.key}>
        <div class="text">{@html html[i]}</div>
        {#each s.items as x (x.id)}
          <div class={['card', x.type, { done: done(x) }]} id={'act-' + x.id}>
            <div class="kind">
              <span>{x.type === 'flow' ? 'Watch the flow: ' + conceptById[x.concept].title : KIND[x.type]}</span>
              {#if done(x)}<span class="ok">Done, {actPoints(x, progress.acts[x.id])} points</span>{/if}
            </div>
            {#if x.type === 'flow'}
              <Flow concept={x.concept} />
            {:else}
              <h3>{x.title}</h3>
              {#if x.simulated}<p class="warn small">Simulated. {x.simulated}</p>{/if}
              {#if x.from}<p class="small mute">Not recorded. {x.from}</p>{/if}
              {#if x.type === 'assign'}<Assign act={x} />
              {:else if x.type === 'order'}<Order act={x} />
              {:else if x.type === 'choice'}<Choice act={x} />
              {:else if x.type === 'predict'}<Predict act={x} />
              {:else if x.type === 'debug'}<Debug act={x} />
              {:else if x.type === 'lab'}<Lab act={x} />
              {:else if x.type === 'fix'}<Fix act={x} />
              {:else if x.type === 'code'}<Code act={x} />
              {:else if x.type === 'hands'}<HandsOn kind={x.kind} />
              {:else if x.type === 'build'}<Build />{/if}
              {#if x.note}<p class="small mute note">{x.note}</p>{/if}
            {/if}
          </div>
        {/each}
      </section>
    {/each}
    {#if lesson.n < lessons.length}
      <button class="primary next" onclick={() => openLesson('l' + (lesson.n + 1))}>Next lesson: {lessons[lesson.n].title}</button>
    {/if}
  </article>
</div>

<style>
  .lesson{display:grid;grid-template-columns:280px minmax(0,980px);gap:64px;justify-content:center;padding:28px 32px 64px}
  .rail{position:sticky;top:20px;align-self:start;max-height:calc(100vh - 180px);overflow:auto;padding-right:4px}
  .rail label{display:block;margin-bottom:4px}
  select{width:100%;min-height:36px;padding:0 6px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:4px;font-size:14px}
  .meter{height:4px;margin-top:12px;background:var(--rule);border-radius:2px;overflow:hidden}
  .meter span{display:block;height:100%;background:var(--teal)}
  .count{margin:6px 0 14px}
  ol{list-style:none;margin:0;padding:0}
  li{margin-bottom:10px}
  .sec,.item{display:block;width:100%;text-align:left;background:none;border:0;padding:3px 0;line-height:1.35}
  .sec{font-weight:600;font-size:14px}
  .item{padding-left:12px;color:var(--mute)}
  .sec.done,.item.done{color:var(--teal)}
  .sec:hover,.item:hover{color:var(--accent)}
  .pager{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
  .read{min-width:0}
  section{scroll-margin-top:12px}
  .text{font-size:16px;line-height:1.7}
  .text :global(h1){font-size:34px;margin-top:0}
  .text :global(h2){margin-top:48px;font-size:25px}
  .text :global(h3){font-size:18px}
  .text :global(pre){background:var(--panel);padding:12px 14px;border-radius:4px;font-size:12.5px}
  .text :global(code){font-size:.88em}
  .text :global(table){border-collapse:collapse;font-size:14.5px;width:100%}
  .text :global(th),.text :global(td){border-bottom:1px solid var(--rule);padding:5px 8px;text-align:left;vertical-align:top}
  .text :global(a){color:var(--accent)}
  .text :global(.file){font-family:'IBM Plex Mono',monospace;font-size:.88em}
  .text :global(blockquote){margin:0;padding:4px 14px;border-left:3px solid var(--line);color:var(--mute)}
  .text :global(details){margin:8px 0;padding:8px 12px;background:var(--panel);border-radius:4px}
  .card{margin:24px 0 32px;padding:18px 22px 22px;border:1px solid var(--rule);border-left:4px solid var(--accent);border-radius:6px;scroll-margin-top:12px}
  .card.flow,.card.done{border-left-color:var(--teal)}
  .kind{display:flex;justify-content:space-between;gap:12px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--mute);margin-bottom:6px}
  .kind .ok{text-transform:none;letter-spacing:0}
  h3{margin:0 0 10px;font-size:20px;font-family:'Schibsted Grotesk',sans-serif}
  .note{margin-top:12px}
  .next{margin-top:24px}
  @media (max-width: 960px){.lesson{grid-template-columns:minmax(0,1fr);gap:16px;padding:16px}.rail{position:static;max-height:none}}
</style>
