// Build MCP requests for exercises and the request lab, and read what comes back
export const V = '2026-07-28';
const NAMED = { 'tools/call': 'name', 'prompts/get': 'name', 'resources/read': 'uri' };

// One request as a client sends it over Streamable HTTP: headers plus JSON-RPC body
export function call(method, params = {}, { id = 1, caps = {}, version = V, headers = {}, meta = {} } = {}) {
  const key = NAMED[method];
  return {
    headers: { 'mcp-protocol-version': version, 'mcp-method': method, ...(key ? { 'mcp-name': params[key] } : {}), ...headers },
    body: { jsonrpc: '2.0', id, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': caps, ...meta } } },
  };
}
export const tool = (name, args = {}, o) => call('tools/call', { name, arguments: args }, o);
export const read = (uri, o) => call('resources/read', { uri }, o);

// A request the learner can edit: HTTP method, one header per line, body text
export function draft(c, method = 'POST') {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...c.headers };
  return { method, headers: Object.entries(headers).map(([k, v]) => k + ': ' + v).join('\n'), body: c.raw ?? JSON.stringify(c.body, null, 2) };
}

// Header lines to an object; a line without a colon is reported, not guessed
export function parseHeaders(text) {
  const out = {}, bad = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const i = line.indexOf(':');
    if (i < 1) bad.push(line);
    else out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return { headers: out, bad };
}

// A raw lab response as checks read it: the reply is the last stream event, or the parsed body
export function asGot(res) {
  let reply = null;
  if (res.events?.length) reply = res.events[res.events.length - 1];
  else if (res.text) { try { reply = JSON.parse(res.text); } catch { reply = res.text; } }
  return { status: res.status, headers: res.headers || {}, reply, events: res.events || [], text: res.text || '' };
}
