// Worker: real TypeScript SDK (@modelcontextprotocol/server 2.6.0), bundled
import { send, exchange, reset } from './ts-core.js';

self.onmessage = async ({ data: { id, op, src, calls, req } }) => {
  try {
    if (op === 'reset') { reset(); self.postMessage({ id }); return; }
    if (op === 'exchange') { self.postMessage({ id, res: await exchange(src, req) }); return; }
    self.postMessage({ id, calls: await send(src, calls) });
  } catch (e) {
    self.postMessage({ id, error: String(e && e.stack || e) });
  }
};
