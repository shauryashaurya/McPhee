<script>
  // Practice for another protocol: a question, the server that was run, and its recorded messages
  import Tabs from '../components/Tabs.svelte';
  import PracticeNav from '../components/PracticeNav.svelte';
  import Exchange from '../components/Exchange.svelte';
  import { exampleById, conceptById, protoRecs } from '../lib/data.js';
  import { pickVariant } from '../lib/logic/variants.js';
  import { solved, faultPoints, questionPoints } from '../lib/logic/score.js';
  import { rng, shuffle, seedFor } from '../lib/logic/random.js';
  import { progress, ui } from '../lib/state.svelte.js';

  const x = exampleById[ui.ex];
  const rec = protoRecs[x.rec];
  const order = shuffle([0, 1, 2], rng(seedFor(ui.seed, x.id)));
  const faults = rec.variants.filter((v) => v.fault);
  let mode = $state('wire');
  let at = $state(0);
  let fault = $state(Math.floor(rng(seedFor(ui.seed, x.id + 'f'))() * faults.length));
  let found = $state(null);

  const tried = $derived(progress.tried[x.id] || []);
  const isSolved = $derived(solved(tried));
  const f = $derived(faults[fault % faults.length]);
  const fLines = $derived(f.text.split('\n'));
  const drillKey = $derived(x.id + ':' + (fault % faults.length));
  const hit = $derived(found === f.bad);

  // Predict the outcome: the seed and a counter pick one recorded change, as on the MCP screen
  let n = $state(0);
  const vKey = $derived(x.id + ':' + ui.seed + ':' + n);
  const v = $derived(rec.variants[pickVariant(rec.variants, ui.seed, x.id + ':' + n)]);
  const vTried = $derived(progress.variants[vKey] || []);
  const vPicked = $derived(progress.variantPicks[vKey] || []);
  const vDone = $derived(vTried.includes(0));
  function predict(c) {
    if (vDone || vPicked.includes(c)) return;
    progress.variants[vKey] = [...vTried, c === v.outcome ? 0 : vTried.length + 1];
    progress.variantPicks[vKey] = [...vPicked, c];
  }

  const modes = [['wire', 'Exchange'], ['break', 'Find the fault'], ['predict', 'Predict the reply']];
  const framing = { lsp: ' Bodies are shown indented. On the wire each is one line, and Content-Length counts its bytes.',
    acp: ' Each message travels as one line of JSON on the agent\'s stdin or stdout.',
    grpc: ' Shown: the method path and metadata the server received, and the exact protobuf bytes, decoded with ledger.proto.' }[x.rec] || '';
  const help = {
    wire: 'Recorded from ' + rec.proto + '. Select a message to read it.' + framing,
    break: 'One thing in this request is wrong. Select the line to see what the server answered.',
    predict: 'Recorded from ' + rec.proto + '. The request below was changed as described. Predict the outcome.',
  };
  // LSP and ACP depend on what was sent before, so say it; a label would give the fault away
  const STATEFUL = x.rec === 'lsp' || x.rec === 'acp';
  const setupText = (s) => (s.length ? 'Sent after: ' + s.join(', ') + '.' : 'Sent as the first message.');

  function answer(i) {
    if (isSolved || tried.includes(i)) return;
    progress.tried[x.id] = [...tried, i];
  }
  function pickLine(i) {
    if (hit) return;
    found = i;
    if (i === f.bad) progress.drills[drillKey] ??= faultPoints(progress.miss[drillKey]);
    else progress.miss[drillKey] = true;
  }
  function another() {
    if (faults.length > 1) fault = fault + 1 + Math.floor(Math.random() * (faults.length - 1));
    found = null;
  }
</script>

<div class="cols">
  <PracticeNav />

  <section class="col q">
    <div class="mono small mute">{conceptById[x.node].title}</div>
    <h1>{x.title}</h1>
    <p class="lead">{x.story}</p>
    <div class="question">{x.q}</div>
    {#each order as i}
      <button class={['option', { right: tried.includes(i) && i === 0, wrong: tried.includes(i) && i !== 0 }]} onclick={() => answer(i)}>{x.opts[i]}</button>
    {/each}
    <div aria-live="polite">
      {#if isSolved}
        <p class="rise">Correct. {x.why}</p>
      {:else if tried.length}
        <p class="rise no">Not this one. Check the messages on the right, then try again.</p>
      {/if}
    </div>
    <div class="codehead small mute">The server that was recorded, {rec.proto}</div>
    <pre class="panel code">{rec.code}</pre>
    <p class="small mute">These SDKs do not run in the browser, so this example has no fix-the-server exercise.</p>
  </section>

  <section class="col tools">
    <Tabs cls="modes" label="Tools" items={modes} value={mode} pick={(id) => { mode = id; found = null; }} />
    <p class="small mute">{help[mode]}</p>

    {#if mode === 'wire'}
      <Exchange steps={rec.steps} bind:at ends={rec.ends} />
    {:else if mode === 'break'}
      {#if f.setup.length || STATEFUL}<p class="small mute">{setupText(f.setup)}</p>{/if}
      <div class="panel lines">
        {#each fLines as l, i}
          <button class={['line mono', { hit: found === i && hit, miss: found === i && !hit }]} onclick={() => pickLine(i)}>{l || ' '}</button>
        {/each}
      </div>
      {#if hit}
        <div class="replytitle">The server answered: {f.outcome}</div>
        <pre class="msg bad rise">{f.reply}</pre>
      {:else if found !== null}
        <p class="no small">That line is valid. Try another.</p>
      {/if}
      <button class="primary another" onclick={another}>Another fault</button>
    {:else}
      <div class="vlabel">{v.label}</div>
      {#if v.setup.length}<p class="small mute">{setupText(v.setup)}</p>{/if}
      <div class="panel lines">
        {#each v.text.split('\n') as l, i}<div class={['line mono', { hit: i === v.bad }]}>{l || ' '}</div>{/each}
      </div>
      <div class="choices">
        {#each rec.choices as c}
          <button class={['pill', { answer: vDone && c === v.outcome, right: vPicked.includes(c) && c === v.outcome, wrong: vPicked.includes(c) && c !== v.outcome }]} onclick={() => predict(c)}>{c}</button>
        {/each}
      </div>
      <div aria-live="polite">
        {#if vDone}
          <p class="rise small">{questionPoints(vTried) ? questionPoints(vTried) + ' points.' : 'Found.'} The server answered:</p>
          <pre class="msg rise">{v.reply}</pre>
        {:else if vTried.length}
          <p class="rise no small">Not this one. Look at the changed line again.</p>
        {/if}
      </div>
      <p class="small mute">Problem {n + 1} from seed {ui.seed}. Another seed gives other problems.</p>
      <button class="primary" onclick={() => (n += 1)}>Next problem</button>
    {/if}
  </section>
</div>

<style>
  .q{flex:3 1 440px}
  .question{border-top:1px solid var(--ink);padding-top:12px;font-weight:600;font-size:17px}
  .codehead{margin:20px 0 8px}
  .code{font-size:12.5px;line-height:1.65;max-height:520px;overflow:auto}
  .tools{flex:3 1 440px;padding-right:32px}
  :global(.tabs.modes){border-bottom:1px solid var(--rule);margin-bottom:12px}
  .lines{padding:8px 0;max-height:560px;overflow:auto}
  .line{display:block;width:100%;text-align:left;border:0;padding:1px 12px;min-height:22px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6;background:transparent}
  .line.hit{background:var(--soft)}
  .line.miss{background:var(--badsoft)}
  .vlabel{font-weight:600;margin-bottom:8px}
  div.line{padding:1px 12px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6}
  div.line.hit{background:var(--soft);box-shadow:inset 3px 0 0 var(--accent)}
  .choices{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
  .replytitle{margin-top:12px;font-weight:600}
  .another{margin-top:12px}
</style>
