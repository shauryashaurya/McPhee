<script>
  // Header, screen switch and theme; no router
  import { ui, progress } from './lib/state.svelte.js';
  import { scenarios } from './lib/data.js';
  import { points } from './lib/logic/progress.js';
  import { lessonPoints } from './lib/logic/acts.js';
  import { lessons } from './lib/lessons/index.js';
  import Lessons from './views/Lessons.svelte';
  import Graph from './views/Graph.svelte';
  import Practice from './views/Practice.svelte';
  import ProtoPractice from './views/ProtoPractice.svelte';
  import { exampleById } from './lib/data.js';
  import Scores from './views/Scores.svelte';
  import Tabs from './components/Tabs.svelte';

  const score = $derived(points(progress, scenarios) + lessons.reduce((n, l) => n + lessonPoints(progress, l), 0));
  // The learning path comes first: where you are and what comes next; lessons teach each step
  const views = [['map', 'Learning path'], ['lessons', 'Lessons'], ['practice', 'Practice'], ['scores', 'Progress']];
  const go = (id) => (ui.view = id);
</script>

<div class="app" data-theme={ui.theme}>
  <header>
    <span class="brand">McPhee</span>
    <nav aria-label="Screens">
      <Tabs label="Screens" items={views} value={ui.view} pick={go} panel="screen" prefix="view" />
    </nav>
    <span class="mono small score" aria-live="polite">Score {score}</span>
    <button class="theme" onclick={() => (ui.theme = ui.theme === 'dark' ? 'light' : 'dark')}>{ui.theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
  </header>

  <main>
    <div id="screen" role="tabpanel" aria-labelledby={'view-' + ui.view}>
    {#if ui.view === 'lessons'}
      <Lessons />
    {:else if ui.view === 'map'}
      <Graph />
    {:else if ui.view === 'practice'}
      {#key ui.ex}{#if exampleById[ui.ex].proto}<ProtoPractice />{:else}<Practice />{/if}{/key}
    {:else}
      <Scores />
    {/if}
    </div>
  </main>

  <footer class="small mute">McPhee: MCP Training Workshop, &copy; 2027 Shaurya Agarwal</footer>
</div>

<style>
  /* Header and footer never scroll away; only the page between them scrolls */
  header{flex:none;display:flex;flex-wrap:wrap;gap:24px;align-items:center;padding:0 32px;min-height:60px;border-bottom:1px solid var(--rule)}
  .app{display:flex;flex-direction:column;height:100vh;min-height:0;overflow:hidden}
  main{flex:1;min-height:0;overflow:auto}
  footer{flex:none;text-align:right;padding:6px 32px 8px;font-size:12px;border-top:1px solid var(--rule)}
  .brand{font-weight:700;font-size:18px}
  .score{margin-left:auto}
  .theme{min-height:36px;padding:0 14px;border:1px solid var(--line);border-radius:18px;background:var(--panel);font-size:13px}
</style>
