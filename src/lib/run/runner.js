// Run learner code in a worker; a run that takes too long kills and replaces the worker
import PyWorker from './py.worker.js?worker';
import TsWorker from './ts.worker.js?worker';

const make = { py: () => new PyWorker(), ts: () => new TsWorker() };
const workers = {};
const booted = {};
let next = 0;

// Whether a worker has finished one run, so its runtime is already downloaded
export const warm = (lang) => !!booted[lang];

// First Python run downloads Pyodide and the SDK, so it gets longer
export function run(lang, src, calls, ms = lang === 'py' ? 120000 : 15000) {
  return post(lang, { src, calls }, ms);
}

// The request lab: one request as written, to a TypeScript server that keeps its state until reset
export const exchange = (src, req) => post('ts', { op: 'exchange', src, req }, 15000);
export const resetLab = () => post('ts', { op: 'reset' }, 15000);

function post(lang, msg, ms) {
  const w = (workers[lang] ||= make[lang]());
  const id = ++next;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      w.terminate();
      delete workers[lang];
      resolve({ error: 'Stopped after ' + ms / 1000 + ' s. Look for a loop that never ends.' });
    }, ms);
    const done = ({ data }) => {
      if (data.id !== id) return;
      clearTimeout(timer);
      booted[lang] = true;
      w.removeEventListener('message', done);
      resolve(data);
    };
    w.addEventListener('message', done);
    w.postMessage({ id, ...msg });
  });
}
