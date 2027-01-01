<script>
  // A situation and a decision
  import Pick from './Pick.svelte';
  import { progress, record } from '../../lib/state.svelte.js';

  let { act } = $props();
</script>

<p class="story">{act.story}</p>
<Pick options={act.options} prompt={act.prompt} key={act.id} done={progress.acts[act.id]?.done} oncheck={(ok) => record(act.id, ok)} />

<style>.story{margin:0 0 8px}</style>
