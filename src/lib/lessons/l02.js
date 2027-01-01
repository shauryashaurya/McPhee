// Lesson 2: every request stands alone
import { call } from '../logic/wire.js';
import { SHOP } from './servers.js';

const bare = (meta, headers = {}) => ({
  headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list', ...headers },
  body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: meta } },
});

export default {
  title: 'Every request stands alone',
  acts: [
    {
      type: 'predict', title: 'A request without capabilities', section: '2.2', concepts: ['meta'],
      ref: { id: 'meta', run: '0|1|0' },
      prompt: 'This tools/list names its protocol version and client, but has no clientCapabilities. What does the server answer?',
      options: [
        { text: 'HTTP 400 with JSON-RPC error -32602', right: true, why: 'clientCapabilities is a required _meta key. A request missing it is malformed: -32602, and HTTP 400.' },
        { text: 'HTTP 200 with the tool list', why: 'The server cannot fall back on an earlier request. Each request must carry what it needs.' },
        { text: 'HTTP 400 with -32022, unsupported version', why: 'The version 2026-07-28 is supported. -32022 is for a version the server does not implement.' },
        { text: 'A request to call initialize first', why: 'There is no initialize in this revision.' },
      ],
      reason: {
        prompt: 'Why is it refused, when the same client may have sent capabilities a second earlier?',
        options: [
          { text: 'Servers must not rely on earlier requests; every request carries its own version and capabilities', right: true, why: 'That is what makes any instance able to serve any request.' },
          { text: 'The server forgot the session because it timed out', why: 'There are no sessions to forget.' },
          { text: 'clientInfo is always required', why: 'clientInfo is optional (clients SHOULD send it). It is present here anyway.' },
        ],
      },
    },
    {
      type: 'lab', title: 'Get refused in every way', section: '2.2', concepts: ['meta'],
      server: SHOP,
      intro: 'Each goal is a different way to be refused before any tool code runs. Change one thing at a time in the request, and read the error\'s code, message and data.',
      presets: [
        { label: 'A valid tools/list', c: call('tools/list'), py: { id: 'meta', run: '0|0|1' } },
        { label: 'server/discover', c: call('server/discover'), py: { id: 'roles', run: '0' } },
      ],
      goals: [
        { text: 'Ask the server which protocol versions it supports without causing an error.', expect: { at: { 'result.supportedVersions': ['2026-07-28'] } }, solve: call('server/discover') },
        { text: 'Get -32022 Unsupported protocol version, and find the supported list in error.data.', hint: 'Use 1999-01-01 in both the header and the body.', expect: { code: -32022, at: { 'error.data.supported': ['2026-07-28'] } }, solve: call('tools/list', {}, { version: '1999-01-01' }) },
        { text: 'Get -32020 by making the header and the body disagree about the version.', expect: { code: -32020 }, solve: bare({ 'io.modelcontextprotocol/protocolVersion': '2025-11-25', 'io.modelcontextprotocol/clientCapabilities': {} }) },
        { text: 'Get -32602 by leaving out a required _meta key.', expect: { code: -32602, status: 400 }, solve: bare({ 'io.modelcontextprotocol/protocolVersion': '2026-07-28' }) },
        { text: 'Get a tool list from a request with no clientInfo at all.', hint: 'The presets already leave clientInfo out: it is optional.', expect: { status: 200, contains: 'count_stock' }, solve: call('tools/list') },
      ],
    },
    {
      type: 'debug', title: 'It broke when the proxy went in', section: '2.2', concepts: ['meta', 'transport'],
      story: 'Every call started failing the day the platform team put a proxy in front of the server. One captured exchange is below (recorded on the Python server).',
      ref: { id: 'meta', run: '2|0|0' },
      prompt: 'Click the line that causes the refusal.',
      mark: '"io.modelcontextprotocol/protocolVersion": "2025-11-25"',
      markWhy: 'The body says 2025-11-25 while the mcp-protocol-version header says 2026-07-28. The server refuses a request whose header and body disagree.',
      diagnose: {
        prompt: 'What do you check first?',
        options: [
          { text: 'Whether the proxy, or a client library behind it, rewrites the version in the header or the body', right: true, why: '-32020 HeaderMismatch means the two copies disagree; find what changes one of them.' },
          { text: 'Whether the server supports 2025-11-25', why: 'Support is not the problem; -32022 would say so. This is -32020.' },
          { text: 'Whether the client called initialize', why: 'There is no handshake in 2026-07-28.' },
          { text: 'Whether the token has expired', why: 'An auth failure is HTTP 401, not a JSON-RPC -32020.' },
        ],
      },
    },
    {
      type: 'code', title: 'Write the version fallback', section: '2.4', concepts: ['meta'],
      task: 'A client supports several versions, newest first. When a reply is the error -32022, it should retry with the newest version both sides support, or give up. Write pickVersion. It runs in your browser.',
      name: 'pickVersion',
      start: `// mine: versions this client supports, newest first
// tried: the version the failed request used
// error: the JSON-RPC error object from the reply
// Return the version to retry with, or null to give up
function pickVersion({ mine, tried, error }) {
  return mine[0];
}
`,
      solution: `function pickVersion({ mine, tried, error }) {
  if (!error || error.code !== -32022) return null;
  const common = mine.filter((v) => error.data.supported.includes(v));
  return common.length && common[0] !== tried ? common[0] : null;
}
`,
      tests: [
        { label: 'The server only supports the older version', input: { mine: ['2026-07-28', '2025-11-25'], tried: '2026-07-28', error: { code: -32022, data: { supported: ['2025-11-25'], requested: '2026-07-28' } } }, want: '2025-11-25' },
        { label: 'Nothing in common', input: { mine: ['2026-07-28'], tried: '2026-07-28', error: { code: -32022, data: { supported: ['2030-01-01'], requested: '2026-07-28' } } }, want: null },
        { label: 'Both supported: newest first', input: { mine: ['2026-07-28', '2025-11-25'], tried: '2024-11-05', error: { code: -32022, data: { supported: ['2025-11-25', '2026-07-28'] } } }, want: '2026-07-28' },
        { label: 'Another error is not a version problem', input: { mine: ['2026-07-28'], tried: '2026-07-28', error: { code: -32602, message: 'missing clientCapabilities' } }, want: null },
        { label: 'Do not retry the version that just failed', input: { mine: ['2026-07-28'], tried: '2026-07-28', error: { code: -32022, data: { supported: ['2026-07-28'] } } }, want: null },
      ],
    },
    {
      type: 'choice', title: 'Scale out', section: '2.1', concepts: ['meta'],
      story: 'You will run six copies of a server behind a round-robin load balancer. Consecutive requests from one client land on different copies.',
      prompt: 'What must each request carry for any copy to serve it? Pick two.',
      options: [
        { text: 'The protocol version in _meta (and the MCP-Protocol-Version header on HTTP)', right: true, why: 'Required on every request.' },
        { text: 'The client capabilities in _meta', right: true, why: 'Required on every request, and relevant to this one only.' },
        { text: 'An Mcp-Session-Id header from the first response', why: 'Sessions were removed in this revision.' },
        { text: 'The result of an earlier server/discover', why: 'Calling discover is optional, and its result is not sent back.' },
      ],
    },
  ],
};
