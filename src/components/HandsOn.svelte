<script>
  // Hands-on check under a host-side workstation: edit, check, read what passed
  import Editor from './Editor.svelte';
  import { checkConfig, CONFIG_START, hookInputs, checkHooks, HOOK_START } from '../lib/logic/handson.js';
  import { progress } from '../lib/state.svelte.js';

  let { kind } = $props();
  const config = kind === 'config';
  let src = $state(config ? CONFIG_START : HOOK_START);
  let result = $state(null), busy = $state(false);

  // A learner's hook runs in a worker and is stopped after two seconds
  function runHooks(code, inputs) {
    return new Promise((done) => {
      const w = new Worker(new URL('../lib/run/hook.worker.js', import.meta.url), { type: 'module' });
      const stop = setTimeout(() => { w.terminate(); done(inputs.map(() => ({ error: 'Stopped after 2 seconds. Is there a loop?' }))); }, 2000);
      w.onmessage = (e) => { clearTimeout(stop); w.terminate(); done(e.data); };
      w.onerror = (e) => { clearTimeout(stop); w.terminate(); done(inputs.map(() => ({ error: e.message }))); };
      w.postMessage({ src: code, inputs });
    });
  }

  async function check() {
    busy = true;
    result = config ? checkConfig(src) : checkHooks(await runHooks($state.snapshot(src), hookInputs()));
    if (result.every((r) => r.ok)) progress.hands[kind] = true;
    busy = false;
  }
</script>

<section class="hands">
  <h2>Try it: {config ? 'make this .mcp.json safe to commit' : 'write the hooks'}</h2>
  {#if config}
    <p class="small">Your team shares the tracker server through the repo. Each person sets TRACKER_TOKEN in their own shell. Fix the file below so Claude Code accepts it and no token is committed.</p>
  {:else}
    <p class="small">Write onHook so refunds over 500 are denied before they reach the payments server, and the model gets an ISO 8601 date next to the Unix time from the orders server. It runs on the three recorded calls above, in your browser. The Agent SDK is not running here: your function receives the same input shape a hook would and returns the same output shape.</p>
  {/if}
  <div class="grid">
    <Editor bind:value={src} label={config ? '.mcp.json' : 'Hook in JavaScript'} indent={2} />
    <div>
      <button class="primary" disabled={busy} onclick={check}>{busy ? 'Checking' : 'Check'}</button>
      <button class="ghost" onclick={() => { src = config ? CONFIG_START : HOOK_START; result = null; }}>Start again</button>
      {#if result}
        <ul aria-live="polite">
          {#each result as r}<li class={r.ok ? 'ok' : 'no'}>{r.ok ? 'Passed' : 'Not yet'}: {r.why}</li>{/each}
        </ul>
        {#if result.every((r) => r.ok)}<p class="ok"><strong>Done.</strong> {config ? 'Commit it, and each person approves the server once.' : 'These rules now hold whatever the model decides.'}</p>{/if}
      {/if}
      {#if !config}
        <p class="small mute">Inputs your function receives, built from the recorded calls:</p>
        <pre class="panel">{JSON.stringify(hookInputs().map((i) => ({ hook_event_name: i.hook_event_name, tool_name: i.tool_name, tool_input: i.tool_input, ...(i.tool_response ? { tool_response: i.tool_response } : {}) })), null, 2)}</pre>
      {/if}
    </div>
  </div>
</section>

<style>
  .hands{margin:0 32px 32px;padding-top:20px;border-top:1px solid var(--rule)}
  h2{font-size:20px;margin:0 0 6px}
  .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:start}
  ul{padding-left:18px;margin:12px 0}
  li{margin:4px 0}
  pre{font-size:12px;max-height:260px;overflow:auto}
  .ghost{margin-left:8px}
</style>
