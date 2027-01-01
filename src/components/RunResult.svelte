<script>
  // What a live run returned, call by call, against what was expected
  // result: { calls?, error?, log? } from the runner; rows: [{ label, want, got, ok }]
  import { show } from '../lib/logic/show.js';

  let { result, rows, detail = null } = $props();
</script>

{#if result.error}
  <p class="no">The server did not run.</p>
  <pre class="msg bad">{result.error}</pre>
{:else}
  {#each rows as r}
    <div class={['row', { ok: r.ok, no: !r.ok }]}><span>{r.label}</span><span class="mono small">{r.ok ? 'as expected' : 'got ' + r.got}</span></div>
  {/each}
  {#if detail}
    <div class="pair">
      <div><div class="small mute">Your server answered</div><pre class="msg bad">{detail.got ? 'HTTP ' + detail.got.status + '\n\n' + show(detail.got.reply) : '(nothing)'}</pre></div>
      <div><div class="small mute">Expected</div><pre class="msg">{detail.want ? 'HTTP ' + detail.want.status + '\n\n' + show(detail.want.reply) : '(nothing)'}</pre></div>
    </div>
  {/if}
{/if}
{#if result.log}
  <div class="small mute">Printed while running</div>
  <pre class="panel">{result.log}</pre>
{/if}

<style>
  .pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px}
  .pair .msg{max-height:360px}
</style>
