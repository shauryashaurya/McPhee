// Run a learner's JavaScript function on inputs in a worker, stopped after two seconds
export function runFunction(src, name, inputs) {
  return new Promise((done) => {
    const w = new Worker(new URL('./hook.worker.js', import.meta.url), { type: 'module' });
    const stop = setTimeout(() => { w.terminate(); done(inputs.map(() => ({ error: 'Stopped after 2 seconds. Is there a loop?' }))); }, 2000);
    w.onmessage = (e) => { clearTimeout(stop); w.terminate(); done(e.data); };
    w.onerror = (e) => { clearTimeout(stop); w.terminate(); done(inputs.map(() => ({ error: e.message }))); };
    w.postMessage({ src, inputs, name });
  });
}
