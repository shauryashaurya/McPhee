<script>
  // Plain code editor: Tab indents instead of leaving the field
  let { value = $bindable(''), label, indent = 4 } = $props();

  let trap = true;
  function key(e) {
    if (e.key === 'Escape') { trap = false; return; }
    if (e.key !== 'Tab' || e.shiftKey || !trap) { trap = true; return; }
    e.preventDefault();
    const t = e.currentTarget, s = t.selectionStart, pad = ' '.repeat(indent);
    value = value.slice(0, s) + pad + value.slice(t.selectionEnd);
    requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + indent; });
  }
</script>

<textarea class="mono" aria-label={label} spellcheck="false" autocapitalize="off" bind:value onkeydown={key}
  rows={Math.min(40, Math.max(10, value.split('\n').length + 1))}></textarea>
<p class="small mute">Tab indents. Press Escape, then Tab, to move on.</p>

<style>
  textarea{box-sizing:border-box;width:100%;padding:16px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink);font-size:12.5px;line-height:1.65;resize:vertical;tab-size:4}
  p{margin:4px 0 0}
</style>
