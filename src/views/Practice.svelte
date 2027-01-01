<script>
  // Practice: a question on one example, its server code, and tools to inspect its messages
  import Tabs from '../components/Tabs.svelte';
  import PracticeNav from '../components/PracticeNav.svelte';
  import { examples, exampleById, conceptById, SETS, BEYOND, variants, exercises } from '../lib/data.js';
  import { pickVariant, choicesFor } from '../lib/logic/variants.js';
  import { firstDifference, outcomeOf } from '../lib/logic/check.js';
  import { questionPoints } from '../lib/logic/score.js';
  import { run, warm } from '../lib/run/runner.js';
  import Editor from '../components/Editor.svelte';
  import RunResult from '../components/RunResult.svelte';
  import { exchange } from '../lib/logic/exchange.js';
  import { faultLines, failed } from '../lib/logic/faults.js';
  import { solved, faultPoints } from '../lib/logic/score.js';
  import { show } from '../lib/logic/show.js';
  import { rng, shuffle, seedFor } from '../lib/logic/random.js';
  import { progress, ui, openExample } from '../lib/state.svelte.js';
  import Exchange from '../components/Exchange.svelte';

  const x = exampleById[ui.ex];
  const order = shuffle([0, 1, 2], rng(seedFor(ui.seed, x.id)));
  const steps = exchange(x);
  let mode = $state('wire');
  let at = $state(0);
  let fault = $state(Math.floor(rng(seedFor(ui.seed, x.id + 'f'))() * x.faults.length));
  let found = $state(null);
  let ran = $state({});

  const tried = $derived(progress.tried[x.id] || []);
  const isSolved = $derived(solved(tried));
  const f = $derived(x.faults[fault % x.faults.length]);
  const fl = $derived(faultLines(f));
  const drillKey = $derived(x.id + ':' + (fault % x.faults.length));
  const hit = $derived(found === fl.bad);
  const modes = [['wire', 'Exchange'], ['break', 'Find the fault'], ...(x.trials.length ? [['trials', 'Retry experiments']] : []), ['predict', 'Predict the reply'], ['fix', 'Fix the server']];

  // Randomized problems: the seed and a counter pick a recorded variant of this example's request
  const pool = variants[x.id];
  const choices = choicesFor(x);
  let n = $state(0);
  const vKey = $derived(x.id + ':' + ui.seed + ':' + n);
  const v = $derived(pool[pickVariant(pool, ui.seed, x.id + ':' + n)]);
  const vLines = $derived(faultLines(v));
  const vTried = $derived(progress.variants[vKey] || []);
  const vPicked = $derived(progress.variantPicks[vKey] || []);
  const vDone = $derived(vTried.includes(0));
  function predictReply(c) {
    if (vDone || vPicked.includes(c)) return;
    progress.variants[vKey] = [...vTried, c === v.outcome ? 0 : vTried.length + 1];
    progress.variantPicks[vKey] = [...vPicked, c];
  }

  // Code exercise: the same requests as the recording, sent to the learner's edited server
  const ex = exercises[x.id];
  let code = $state({ py: ex.py.broken, ts: ex.ts.broken });
  let running = $state(false);
  let result = $state(null);
  const want = $derived(ui.lang === 'py' ? x.calls.map((c) => ({ status: c.status, reply: c.reply })) : ex.ts.calls);
  const cKey = $derived(x.id + ':' + ui.lang);
  async function runFix() {
    running = true;
    result = null;
    const r = await run(ui.lang, code[ui.lang], x.calls.map((c) => ({ headers: c.headers, body: c.body })));
    const diff = r.error ? 0 : firstDifference(want, r.calls);
    const rec = progress.code[cKey] || { runs: 0, passed: false };
    if (!rec.passed) progress.code[cKey] = { runs: rec.runs + 1, passed: diff === -1 };
    result = { ...r, diff, lang: ui.lang };
    running = false;
  }
  const fixRows = $derived(result && !result.error ? want.map((w, i) => ({
    label: x.calls[i].body.method + ' (id ' + x.calls[i].body.id + ')',
    ok: result.diff === -1 || i < result.diff, got: result.calls[i] ? outcomeOf(result.calls[i].reply) + ', HTTP ' + result.calls[i].status : 'no reply',
  })) : []);
  const help = {
    wire: 'Recorded from the Python SDK. Select a message to read it.' + (BEYOND.includes(x.node) ? ' It shows the underlying call only; the question goes further.' : ''),
    break: 'One thing in this request is wrong. Select the line to see what the server answered.',
    trials: 'Each was sent to a running server. Predict the answer, then run it.',
    predict: 'Recorded from the Python SDK. The request below was changed as described. Predict what the server answers.',
    fix: 'This server has one defect. Edit it on the left, then run it in your browser on the real SDK. It passes when its replies match the recorded ones.',
  };

  function answer(i) {
    if (isSolved || tried.includes(i)) return;
    progress.tried[x.id] = [...tried, i];
  }
  function pickLine(i) {
    if (hit) return;
    found = i;
    if (i === fl.bad) progress.drills[drillKey] ??= faultPoints(progress.miss[drillKey]);
    else progress.miss[drillKey] = true;
  }
  function another() {
    if (x.faults.length > 1) fault = fault + 1 + Math.floor(Math.random() * (x.faults.length - 1));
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
    <Tabs cls="code-tabs" label="Server language" items={[['py', 'Python server'], ['ts', 'TypeScript server']]} value={ui.lang} pick={(id) => (ui.lang = id)} />
    {#if mode === 'fix'}
      <Editor bind:value={code[ui.lang]} label={(ui.lang === 'py' ? 'Python' : 'TypeScript') + ' server to fix'} indent={ui.lang === 'py' ? 4 : 2} />
    {:else}
      <pre class="panel code">{x[ui.lang]}</pre>
    {/if}
  </section>

  <section class="col tools">
    <Tabs cls="modes" label="Tools" items={modes} value={mode} pick={(id) => { mode = id; found = null; }} />
    <p class="small mute">{help[mode]}</p>

    {#if mode === 'wire'}
      <Exchange {steps} bind:at />
    {:else if mode === 'break'}
      <div class="panel lines">
        {#each fl.lines as l, i}
          <button class={['line mono', { hit: found === i && hit, miss: found === i && !hit }]} onclick={() => pickLine(i)}>{l || ' '}</button>
        {/each}
      </div>
      {#if hit}
        <div class="replytitle">Server answered HTTP {f.status}</div>
        <pre class="msg bad rise">{show(f.reply.error || f.reply.result)}</pre>
      {:else if found !== null}
        <p class="no small">That line is valid. Try another.</p>
      {/if}
      <button class="primary another" onclick={another}>Another fault</button>
    {:else if mode === 'predict'}
      <div class="vlabel">{v.label}</div>
      <div class="panel lines">
        {#each vLines.lines as l, i}<div class={['line mono', { hit: i === vLines.bad }]}>{l || ' '}</div>{/each}
      </div>
      <div class="choices">
        {#each choices as c}
          <button class={['pill', { answer: vDone && c === v.outcome, right: vPicked.includes(c) && c === v.outcome, wrong: vPicked.includes(c) && c !== v.outcome }]} onclick={() => predictReply(c)}>{c}</button>
        {/each}
      </div>
      <div aria-live="polite">
        {#if vDone}
          <p class="rise small">{questionPoints(vTried) ? questionPoints(vTried) + ' points.' : 'Found.'} The server answered HTTP {v.status}:</p>
          <pre class="msg rise">{show(v.reply)}</pre>
        {:else if vTried.length}
          <p class="rise no small">Not this one. Look at the changed line again.</p>
        {/if}
      </div>
      <p class="small mute">Problem {n + 1} from seed {ui.seed}. Another seed gives other problems.</p>
      <button class="primary" onclick={() => (n += 1)}>Next problem</button>
    {:else if mode === 'fix'}
      <p class="hint"><strong>Hint.</strong> {ex[ui.lang].hint}</p>
      <div class="runbar">
        <button class="primary" onclick={runFix} disabled={running}>{running ? 'Running' : 'Run my ' + (ui.lang === 'py' ? 'Python' : 'TypeScript') + ' server'}</button>
        <button class="ghost" onclick={() => (code[ui.lang] = ex[ui.lang].broken)}>Start again</button>
      </div>
      {#if running && ui.lang === 'py' && !warm('py')}
        <p class="small mute">The first Python run downloads Pyodide and the MCP SDK, about 10 MB. Later runs take a second.</p>
      {/if}
      {#if result && result.lang === ui.lang}
        {#if !result.error && result.diff === -1}
          <p class="ok rise"><strong>Fixed.</strong> Every reply matches the recording.</p>
        {:else if !result.error}
          <p class="no rise">Call {result.diff + 1} differs from the recording.</p>
        {/if}
        <RunResult {result} rows={fixRows} detail={!result.error && result.diff >= 0 ? { got: result.calls[result.diff], want: want[result.diff] } : null} />
      {/if}
      <p class="small mute">{ui.lang === 'py' ? 'Runs mcp 2.4.1 in Pyodide. Sync tool functions run inline because the browser has no threads.' : 'Runs @modelcontextprotocol/server 2.6.0 in a worker. Only the SDK and zod can be imported.'}</p>
    {:else}
      {#each x.trials as [name, r], i}
        <div class="trial">
          <button class="run" onclick={() => (ran[i] = true)}>
            <span>{name}</span>
            <span class={['mono small', { no: ran[i] && failed(r), ink: ran[i] && !failed(r) }]}>{ran[i] ? (failed(r) ? 'rejected' : 'accepted') : 'run'}</span>
          </button>
          {#if ran[i]}<pre class="rise">{show(r.error || r.result)}</pre>{/if}
        </div>
      {/each}
    {/if}
  </section>
</div>

<style>
  .q{flex:3 1 440px}
  .question{border-top:1px solid var(--ink);padding-top:12px;font-weight:600;font-size:17px}
  :global(.tabs.code-tabs){margin:20px 0 8px}
  .code{font-size:12.5px;line-height:1.65}
  .tools{flex:3 1 440px;padding-right:32px}
  :global(.tabs.modes){border-bottom:1px solid var(--rule);margin-bottom:12px}
  .lines{padding:8px 0}
  .line{display:block;width:100%;text-align:left;border:0;padding:1px 12px;min-height:22px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6;background:transparent}
  .line.hit{background:var(--soft)}
  .line.miss{background:var(--badsoft)}
  .vlabel{font-weight:600;margin-bottom:8px}
  div.line{padding:1px 12px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6}
  div.line.hit{background:var(--soft);box-shadow:inset 3px 0 0 var(--accent)}
  .choices{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
  .hint{margin:0 0 12px}
  .runbar{display:flex;gap:12px;align-items:center;margin-bottom:12px}
  .replytitle{margin-top:12px;font-weight:600}
  .another{margin-top:12px}
  .trial{border-bottom:1px solid var(--rule);padding:6px 0}
  .run{display:flex;justify-content:space-between;gap:12px;width:100%;min-height:40px;padding:0;background:none;border:0;text-align:left;font-weight:500}
  .run span:last-child{color:var(--accent)}
  .run .no{color:var(--bad)}
  .run .ink{color:var(--ink)}
</style>
