<script>
  // Write any request, send it to a live TypeScript server, read the reply; goals are met by what comes back
  import { exchange, resetLab } from '../../lib/run/runner.js';
  import { draft, parseHeaders, asGot } from '../../lib/logic/wire.js';
  import { expect } from '../../lib/logic/acts.js';
  import { recordedRun, stepsOf } from '../../lib/lessons/view.js';
  import { progress, observe } from '../../lib/state.svelte.js';
  import Exchange from '../Exchange.svelte';

  let { act } = $props();
  // The lesson remounts this for each activity, so reading act once is enough
  // svelte-ignore state_referenced_locally
  if (!progress.acts[act.id]?.goals) progress.acts[act.id] = { tries: 0, done: false, ...progress.acts[act.id], goals: [] };
  const rec = $derived(progress.acts[act.id]);
  let method = $state('POST');
  let headers = $state('');
  let body = $state('');
  let preset = $state(null);
  let got = $state(null);
  let sending = $state(false);
  let fresh = $state([]);
  let hint = $state({});
  let at = $state(0);

  function load(p) {
    const d = draft(p.c, p.method ?? 'POST');
    method = d.method; headers = d.headers; body = d.body; preset = p; at = 0;
  }
  // svelte-ignore state_referenced_locally
  load(act.presets[0]);

  async function send() {
    const h = parseHeaders(headers);
    if (h.bad.length) { got = { error: 'Each header line needs a name, a colon and a value: ' + h.bad.join(', ') }; return; }
    sending = true;
    const r = await exchange(act.server, { method, headers: h.headers, body });
    sending = false;
    got = r.error ? { error: r.error } : asGot(r.res);
    if (got.error) return;
    fresh = act.goals.map((g, i) => i).filter((i) => !rec.goals.includes(i) && expect(act.goals[i].expect, got).ok);
    // Each goal reached is a right answer; a send that reaches none is exploring, not evidence
    fresh.forEach(() => observe(act.id, true));
    rec.goals = [...rec.goals, ...fresh];
    rec.tries += 1;
    if (rec.goals.length === act.goals.length) rec.done = true;
  }
  async function reset() { await resetLab(); got = null; }

  const SHOWN = ['content-type', 'www-authenticate', 'allow'];
  const pretty = (v) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  const met = (i) => rec.goals.includes(i);
  const py = $derived(preset?.py ? recordedRun(preset.py) : null);
</script>

<p>{act.intro}</p>
<p class="live small">Live: every request runs on the real TypeScript SDK 2.6.0 in your browser. The Python replies below are recordings.</p>

<div class="presets" role="group" aria-label="Start from">
  <span class="small mute">Start from:</span>
  {#each act.presets as p}<button class="pill" onclick={() => load(p)}>{p.label}</button>{/each}
</div>

<div class="req">
  <label class="small" for="m-{act.id}">HTTP method</label>
  <select id="m-{act.id}" bind:value={method}>{#each ['POST', 'GET', 'DELETE'] as m}<option>{m}</option>{/each}</select>
  <label class="small" for="h-{act.id}">Headers, one per line</label>
  <textarea id="h-{act.id}" class="mono" spellcheck="false" rows={Math.max(3, headers.split('\n').length)} bind:value={headers}></textarea>
  <label class="small" for="b-{act.id}">Body</label>
  <textarea id="b-{act.id}" class="mono" spellcheck="false" rows={Math.min(24, Math.max(6, body.split('\n').length))} bind:value={body}></textarea>
  <div class="bar">
    <button class="primary" onclick={send} disabled={sending}>{sending ? 'Sending' : 'Send'}</button>
    <button class="ghost" onclick={reset}>Restart the server</button>
    <span class="small mute">Restarting clears anything the server keeps between requests.</span>
  </div>
</div>

{#if got}
  <h3>Reply from TypeScript, live</h3>
  {#if got.error}
    <pre class="msg bad">{got.error}</pre>
  {:else}
    <pre class="msg" aria-live="polite">HTTP {got.status}{#each SHOWN.filter((k) => got.headers[k]) as k}{'\n' + k + ': ' + got.headers[k]}{/each}{'\n\n'}{#if got.events.length}{got.events.map((e, i) => 'event ' + (i + 1) + ': ' + pretty(e)).join('\n\n')}{:else}{got.text ? pretty(got.reply) : '(empty body)'}{/if}</pre>
    {#if fresh.length}<p class="ok small" role="status">Goal reached: {fresh.map((i) => act.goals[i].text).join(' ')}</p>{/if}
  {/if}
{/if}

{#if py}
  <h3>Python SDK 2.4.1, recorded, for the preset "{preset.label}"</h3>
  <Exchange steps={stepsOf(py)} bind:at />
{/if}

<h3>Goals ({rec.goals.length} of {act.goals.length})</h3>
<ul class="goals">
  {#each act.goals as g, i}
    <li class={{ met: met(i) }}>
      <span class="mark mono" aria-hidden="true">{met(i) ? 'done' : ''}</span>
      <span>{g.text}{#if met(i)}<span class="sr"> (done)</span>{/if}
        {#if met(i) && g.after}<span class="after small">{g.after}</span>{/if}
        {#if !met(i) && g.hint}
          {#if hint[i]}<span class="after small">{g.hint}</span>{:else}<button class="link small" onclick={() => (hint[i] = true)}>Hint</button>{/if}
        {/if}
      </span>
    </li>
  {/each}
</ul>

<style>
  .live{margin:0 0 12px;padding:6px 10px;border-left:3px solid var(--teal);background:var(--panel)}
  .presets{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px}
  .presets .pill{min-height:32px;font-size:13px}
  .req{display:grid;gap:4px}
  .req label{margin-top:6px;font-weight:600}
  select{justify-self:start;min-height:36px;padding:0 8px;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:4px}
  textarea{box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink);font-size:12.5px;line-height:1.6;resize:vertical}
  .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px}
  h3{margin:20px 0 4px;font-size:15px}
  .goals{list-style:none;padding:0;margin:0}
  .goals li{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--rule)}
  .mark{flex:none;width:36px;font-size:11px;color:var(--teal);padding-top:2px}
  .met{color:var(--mute)}
  .after{display:block;margin-top:4px;color:var(--ink)}
  .link{background:none;border:0;padding:0 0 0 8px;color:var(--accent);text-decoration:underline}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
</style>
