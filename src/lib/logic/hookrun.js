// Runs learner code; kept apart from the data so a worker can load it alone
// Runs the learner's function (onHook by default) on each input; a hook that returns nothing allows the call; call it inside a worker in the browser
export function runHookSource(src, inputs, name = 'onHook') {
  let fn;
  try { fn = new Function(src + '\nreturn ' + name + ';')(); } catch (e) { return inputs.map(() => ({ error: String(e.message || e) })); }
  if (typeof fn !== 'function') return inputs.map(() => ({ error: 'Define a function named ' + name }));
  return inputs.map((input) => {
    try { const out = fn(structuredClone(input)); return { output: name === 'onHook' ? out ?? {} : out ?? null }; } catch (e) { return { error: String(e.message || e) }; }
  });
}
