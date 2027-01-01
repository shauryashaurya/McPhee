// Worker: real Python SDK (mcp 2.4.1) in Pyodide 0.29.5, loaded from a CDN on first use
import runner from './runner.py?raw';

export const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';
let ready;

async function boot() {
  const { loadPyodide } = await import(/* @vite-ignore */ PYODIDE + 'pyodide.mjs');
  const py = await loadPyodide({ indexURL: PYODIDE });
  await py.loadPackage('micropip');
  await py.pyimport('micropip').install(['mcp==2.4.1']);
  py.runPython(runner);
  return py;
}

self.onmessage = async ({ data: { id, src, calls } }) => {
  try {
    ready ||= boot();
    const py = await ready;
    const out = await py.globals.get('run')(src, JSON.stringify(calls));
    self.postMessage({ id, ...JSON.parse(out) });
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
