// Run a learner's TypeScript MCP server on the real SDK, in a worker or in Node
import * as server from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { transform } from 'sucrase';

// The SDK learner code runs against, for tools that must use the same copy
export { server as sdk };

const MODULES = { '@modelcontextprotocol/server': server, 'zod/v4': z, zod: z };

// Turn ESM/TS source into a function body and return its exports
export function load(src) {
  const { code } = transform(src, { transforms: ['typescript', 'imports'] });
  const exports = {};
  const require = (name) => {
    if (!(name in MODULES)) throw new Error('Only these imports are available: ' + Object.keys(MODULES).join(', '));
    return MODULES[name];
  };
  new Function('require', 'exports', code)(require, exports);
  if (typeof exports.createServer !== 'function' && typeof exports.fetch !== 'function') throw new Error('Export a function named createServer, or a fetch function');
  return exports;
}

// A module that exports fetch serves requests itself, for example with auth in front of the handler
export function serverFetch(exports) {
  if (typeof exports.fetch === 'function') return (r) => exports.fetch(r);
  const handler = server.createMcpHandler(exports.createServer);
  return (r) => handler.fetch(r);
}

// Every data line of an event stream, parsed
const streamEvents = (text) => text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).filter(Boolean).map((d) => JSON.parse(d));

// Read a JSON body, or an event stream whose last event is the reply
async function parse(res) {
  const text = await res.text();
  if (!(res.headers.get('content-type') || '').includes('text/event-stream')) {
    try { return { reply: text ? JSON.parse(text) : null, events: [] }; } catch { return { reply: text, events: [] }; }
  }
  const events = streamEvents(text);
  return { reply: events.length ? events[events.length - 1] : null, events };
}

// Servers opened by the request lab keep their state between sends, until reset
const open = new Map();
export const reset = () => open.clear();

// Send one request exactly as written: any method, headers and raw body
export async function exchange(src, { method = 'POST', headers = {}, body = '' }) {
  if (!open.has(src)) open.set(src, serverFetch(load(src)));
  const res = await open.get(src)(new Request('http://local/mcp', { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : body }));
  const text = await res.text();
  const stream = (res.headers.get('content-type') || '').includes('text/event-stream');
  return { status: res.status, headers: Object.fromEntries(res.headers), text, events: stream ? streamEvents(text) : [] };
}

// A retry answers the keys this server asked for, with the recorded answers, and returns its requestState
export function retry(body, prev) {
  const r = prev && prev.result;
  if (!r || r.resultType !== 'input_required' || !body.params) return body;
  const answers = Object.values(body.params.inputResponses || {});
  const keys = Object.keys(r.inputRequests || {});
  const params = { ...body.params };
  if (answers.length) params.inputResponses = Object.fromEntries(keys.map((k, i) => [k, answers[Math.min(i, answers.length - 1)]]));
  if ('requestState' in params || r.requestState) params.requestState = r.requestState;
  return { ...body, params };
}

// Send calls in order, as a client that answers what it is asked
export async function send(src, calls) {
  const fetch = serverFetch(load(src));
  const out = [];
  for (const c of calls) {
    const body = retry(structuredClone(c.body), out.length ? out[out.length - 1].reply : null);
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...c.headers };
    const res = await fetch(new Request('http://local/mcp', { method: 'POST', headers, body: JSON.stringify(body) }));
    out.push({ status: res.status, ...(await parse(res)) });
  }
  return out;
}
