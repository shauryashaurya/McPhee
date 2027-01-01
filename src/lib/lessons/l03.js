// Lesson 3: transports and headers
import { tool } from '../logic/wire.js';
import { SHOP } from './servers.js';

const count = tool('count_stock', { item: 'apple' });
const withHeaders = (h, drop) => {
  const headers = { ...count.headers, ...h };
  if (drop) delete headers[drop];
  return { headers, body: count.body };
};

const FRONT = `
// Serve every request through this function, so checks can run before the MCP handler
const handler = createMcpHandler(createServer);
export async function fetch(request) {
  return handler.fetch(request);
}
`;
const START = SHOP.replace("import { McpServer } from '@modelcontextprotocol/server';",
  "import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';") + FRONT;
const SOLUTION = SHOP.replace("import { McpServer } from '@modelcontextprotocol/server';",
  "import { McpServer, createMcpHandler, originValidationResponse, localhostAllowedOrigins } from '@modelcontextprotocol/server';") + `
// Serve every request through this function, so checks can run before the MCP handler
const handler = createMcpHandler(createServer);
export async function fetch(request) {
  return originValidationResponse(request, localhostAllowedOrigins()) ?? handler.fetch(request);
}
`;

export default {
  title: 'Transports and headers',
  acts: [
    {
      type: 'assign', title: 'stdio or Streamable HTTP?', section: '3.1', concepts: ['transport'],
      prompt: 'Which transport does each statement describe?',
      cats: ['stdio', 'Streamable HTTP', 'Both'],
      items: [
        { text: 'The client starts the server as a subprocess', cat: 'stdio', why: 'On stdio the client owns the process.' },
        { text: 'One POST per JSON-RPC message', cat: 'Streamable HTTP', why: 'Every message is its own POST to one endpoint.' },
        { text: 'A stray print() or console.log() breaks the protocol', cat: 'stdio', why: 'stdout carries only MCP messages; log to stderr.' },
        { text: 'Cancel a request by closing its response stream', cat: 'Streamable HTTP', why: 'Closing the stream is the cancellation on HTTP.' },
        { text: 'Cancel a request with notifications/cancelled', cat: 'stdio', why: 'There is no per-request stream to close on stdio.' },
        { text: 'Mcp-Method and Mcp-Name repeat what the body says', cat: 'Streamable HTTP', why: 'Headers exist only on HTTP; stdio has none.' },
        { text: 'The server must check the Origin header', cat: 'Streamable HTTP', why: 'Web pages can reach local HTTP servers, not subprocesses.' },
        { text: 'Every request carries protocolVersion and clientCapabilities in _meta', cat: 'Both', why: 'The message body is the same on both transports.' },
      ],
    },
    {
      type: 'predict', title: 'The header that lies', section: '3.2', concepts: ['transport'],
      ref: { id: 'transport', run: '1' },
      prompt: 'The body calls count_stock, but the mcp-name header says drop_stock. What does the Python server do?',
      options: [
        { text: 'Refuses it: HTTP 400, -32020', right: true, why: 'Header and body must agree.' },
        { text: 'Runs count_stock, because the body is what counts', why: 'Then a gateway routing on the header could be fooled.' },
        { text: 'Runs drop_stock', why: 'The server never runs what only a header names.' },
        { text: 'Answers 404, unknown tool', why: 'The tool exists; the problem is the disagreement.' },
      ],
      reason: {
        prompt: 'Why refuse a request whose body is perfectly valid?',
        options: [
          { text: 'Gateways and rate limiters route and meter on the headers without reading the body; that is only safe if servers reject headers that lie', right: true, why: 'Otherwise a request metered as a harmless tool could run a dangerous one.' },
          { text: 'To save the server from parsing the body', why: 'The server parses the body anyway to compare.' },
          { text: 'Because headers are signed', why: 'They are not. Agreement is the only check.' },
        ],
      },
    },
    {
      type: 'lab', title: 'Headers, methods and origins', section: '3.2', concepts: ['transport'],
      server: SHOP,
      intro: 'The same server over HTTP. Change headers and the HTTP method, and compare what this TypeScript server does with what the Python server did in the recordings.',
      presets: [
        { label: 'Correct POST', c: count, py: { id: 'transport', run: '0' } },
        { label: 'From another website', c: withHeaders({ origin: 'https://evil.example' }), py: { id: 'transport', run: '4' } },
        { label: 'HTTP GET', c: count, method: 'GET', py: { id: 'transport', run: '3' } },
      ],
      goals: [
        { text: 'Get -32020 by making mcp-name disagree with the body.', expect: { code: -32020 }, solve: withHeaders({ 'mcp-name': 'drop_stock' }) },
        { text: 'Get -32020 by leaving the mcp-method header out.', expect: { code: -32020 }, solve: withHeaders({}, 'mcp-method') },
        { text: 'Get HTTP 405 by using GET instead of POST.', expect: { status: 405 }, solve: { ...count, method: 'GET' } },
        { text: 'Send the call with origin: https://evil.example and see whether this server refuses it.', after: 'It served it with HTTP 200. The Python server answered 403 in the recording. The spec says servers MUST refuse an invalid Origin with 403, so this TypeScript server needs a check in front: the next activity.', expect: { status: 200 }, solve: withHeaders({ origin: 'https://evil.example' }) },
      ],
    },
    {
      type: 'fix', title: 'Stop web pages driving a local server', section: '3.3', concepts: ['transport', 'trust'],
      task: 'This server runs on 127.0.0.1 for one person. Any web page they visit can send it requests. Make it refuse requests whose Origin is not local, with HTTP 403, and still serve local ones. The SDK exports originValidationResponse(request, allowedHostnames), which returns a 403 Response or undefined, and localhostAllowedOrigins().',
      langs: { ts: { start: START, solution: SOLUTION } },
      note: 'TypeScript only: the Python SDK already refused the foreign Origin in the recording.',
      checks: [
        { label: 'A call with no Origin is served', call: count, expect: { status: 200, outcome: 'A result' } },
        { label: 'A call from a local page is served', call: withHeaders({ origin: 'http://localhost:5173' }), expect: { status: 200 } },
        { label: 'A call from https://evil.example gets 403', call: withHeaders({ origin: 'https://evil.example' }), expect: { status: 403 } },
      ],
    },
    {
      type: 'choice', title: 'The stream dropped during a payment', section: '3.4', concepts: ['transport', 'handles'],
      story: 'A tools/call that charges a card is streaming progress over HTTP when the connection drops after 40 seconds. The client does not know whether the charge happened.',
      prompt: 'What is the right design? Pick two.',
      options: [
        { text: 'The client sends the request again with a new id; there is no stream resumption', right: true, why: 'Last-Event-ID resumption was removed in this revision.' },
        { text: 'The tool takes an idempotency key argument, so a repeated call with the same key charges once', right: true, why: 'Retrying is only safe if the tool is safe to repeat.' },
        { text: 'The client reconnects with Last-Event-ID to resume the stream', why: 'Removed in 2026-07-28.' },
        { text: 'The client reuses the same JSON-RPC id so the server knows it is a retry', why: 'A new request needs a new id; use an explicit argument to mark repeats.' },
      ],
    },
  ],
};
