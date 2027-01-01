<script>
  // Messages between client and server. Select one to read it, or play them in order.
  // steps: [{ label, dir: 'req' | 'res' | 'human' | 'local', text }]; human and local carry no protocol message
  import { reducedMotion } from '../lib/state.svelte.js';

  let { steps, at = $bindable(0), lanes = true, ends = ['Client', 'Server'] } = $props();
  const shown = $derived(Math.min(at, steps.length - 1));
  let playing = $state(false);
  let timer;

  // Play from the first message, one every 1.2 s, to show the order of a whole call
  function play() {
    clearInterval(timer);
    at = 0;
    playing = true;
    timer = setInterval(() => {
      if (at >= steps.length - 1) { clearInterval(timer); playing = false; return; }
      at += 1;
    }, reducedMotion() ? 600 : 1200);
  }
  $effect(() => () => clearInterval(timer));
</script>

<div class="head"><span>{ends[0]}</span>{#if steps.length > 1}<button class="ghost small" onclick={play} disabled={playing}>{playing ? 'Playing' : 'Play in order'}</button>{/if}<span>{ends[1]}</span></div>
{#each steps as t, i}
  <button class={['step', { on: i === shown }]} onclick={() => { clearInterval(timer); playing = false; at = i; }} aria-current={i === shown}>
    <span class="label">{t.label}</span>
    <svg width="100%" height="12" aria-hidden="true">
      <line x1="0" y1="6" x2="100%" y2="6" class={[t.dir, { live: i === shown }]}></line>
      {#if i === shown && (t.dir === 'req' || t.dir === 'res')}
        <circle r="4" cy="6" class="packet {t.dir}"></circle>
      {/if}
    </svg>
    {#if lanes}
      <span class="ends small mute">
        <span>{{ human: 'person', local: 'host only', req: 'sends', res: 'receives' }[t.dir]}</span>
        <span>{{ req: 'receives', res: 'sends' }[t.dir] || ''}</span>
      </span>
    {/if}
  </button>
{/each}
{#key shown}
  <pre class="msg rise">{steps[shown].text}</pre>
{/key}

<style>
  .head{display:flex;justify-content:space-between;align-items:center;font-weight:600;border-bottom:1px solid var(--ink);padding-bottom:4px}
  .head button{font-weight:400;min-height:30px}
  .step{display:block;width:100%;background:none;border:0;padding:8px 0;font-size:14px}
  .step.on{font-weight:600}
  .label{display:block;text-align:center}
  svg{display:block;overflow:visible}
  line{stroke:var(--line);stroke-width:2;stroke-dasharray:14 6}
  line.res{stroke-dasharray:5 5}
  line.human,line.local{stroke-dasharray:2 6}
  line.live{stroke:var(--accent);animation:flow 1s linear infinite}
  line.live.res{animation-direction:reverse}
  line.live.human,line.live.local{animation:none}
  .packet{fill:var(--accent);animation:go 1.2s ease-in-out forwards}
  .packet.res{animation-name:back}
  @keyframes go{from{cx:0%}to{cx:100%}}
  @keyframes back{from{cx:100%}to{cx:0%}}
  @media (prefers-reduced-motion: reduce){.packet{display:none}}
  .ends{display:flex;justify-content:space-between}
</style>
