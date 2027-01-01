// Lesson 13: editor protocols, LSP and the Agent Client Protocol
const SPEC = 'Nothing here was recorded. The messages follow the LSP 3.17 and Agent Client Protocol specifications, checked 2027-01-02.';

// The expected framing, computed with the same byte count a reader uses
const frame = (m) => { const b = JSON.stringify(m); return 'Content-Length: ' + new TextEncoder().encode(b).length + '\r\n\r\n' + b; };
const shutdown = { jsonrpc: '2.0', id: 2, method: 'shutdown' };
const log = { jsonrpc: '2.0', method: 'window/logMessage', params: { type: 3, message: 'caf\u00e9' } };

export default {
  title: 'Editor protocols: LSP and the Agent Client Protocol',
  track: 'Other protocols',
  acts: [
    {
      type: 'assign', title: 'LSP, MCP or both?', section: '13.1', concepts: ['lsp', 'meta'],
      prompt: 'Which protocol does each property belong to: LSP, MCP 2026-07-28, or both?',
      cats: ['LSP', 'MCP 2026-07-28', 'Both'],
      items: [
        { text: 'Messages are JSON-RPC 2.0 requests, responses and notifications', cat: 'Both', why: 'MCP took the base format from the same tradition.' },
        { text: 'A Content-Length header before every message on stdio', cat: 'LSP', why: 'MCP stdio uses one JSON message per line instead.' },
        { text: 'Capabilities exchanged once, in an initialize request', cat: 'LSP', why: 'MCP 2026-07-28 removed the handshake.' },
        { text: 'Capabilities sent in _meta on every request', cat: 'MCP 2026-07-28', why: 'Lesson 2.' },
        { text: 'The server pushes notifications nobody asked for, such as diagnostics', cat: 'LSP', why: 'An MCP server answers requests; changes reach clients through subscriptions/listen.' },
        { text: 'The server holds every open document between requests', cat: 'LSP', why: 'MCP servers keep no session; state lives behind handles.' },
      ],
    },
    {
      type: 'code', title: 'Frame an LSP message', section: '13.2', concepts: ['lsp'], from: SPEC,
      task: 'Write frame. It receives a JSON-RPC message object and returns the string to write to the language server: the header "Content-Length: N", then \\r\\n\\r\\n, then the JSON. N is the number of UTF-8 bytes of the JSON, not its length in characters.',
      name: 'frame',
      start: `function frame(msg) {
  const body = JSON.stringify(msg);
  return 'Content-Length: ' + body.length + '\\r\\n\\r\\n' + body;
}
`,
      solution: `function frame(msg) {
  const body = JSON.stringify(msg);
  const bytes = new TextEncoder().encode(body).length;
  return 'Content-Length: ' + bytes + '\\r\\n\\r\\n' + body;
}
`,
      tests: [
        { label: 'shutdown, all ASCII', input: shutdown, want: frame(shutdown) },
        { label: 'A log message with an accented letter', input: log, want: frame(log) },
      ],
    },
    {
      type: 'order', title: 'An LSP session', section: '13.3', concepts: ['lsp'], from: SPEC,
      prompt: 'An editor opens a file, the person edits it and hovers over a name, then closes the editor. Put the messages in order.',
      items: [
        { text: 'initialize request, with the editor\'s capabilities' },
        { text: 'initialized notification' },
        { text: 'textDocument/didOpen with the full text' },
        { text: 'textDocument/didChange with the edit' },
        { text: 'textDocument/hover request' },
        { text: 'shutdown request' },
        { text: 'exit notification' },
      ],
    },
    {
      type: 'order', title: 'An ACP prompt turn', section: '13.4', concepts: ['acp'], from: SPEC,
      prompt: 'An editor runs a coding agent and the person asks it to fix a failing test. Put the Agent Client Protocol messages in order.',
      items: [
        { text: 'initialize' },
        { text: 'session/new with the working directory and mcpServers' },
        { text: 'session/prompt with the person\'s request' },
        { text: 'session/update notifications: the agent\'s plan and a tool call' },
        { text: 'session/request_permission before the agent runs the test command' },
        { text: 'The session/prompt response, with a stop reason' },
      ],
    },
    {
      type: 'choice', title: 'Giving the agent the team\'s tools', section: '13.4', concepts: ['acp', 'config'], from: SPEC,
      story: 'Your editor runs a coding agent over ACP. The team wants that agent to reach the issue tracker\'s MCP server at https://issues.internal/mcp.',
      prompt: 'How does the editor make it available?',
      options: [
        { text: 'List it in mcpServers in session/new, as an HTTP server if the agent declared mcpCapabilities.http', right: true, why: 'The editor hands MCP servers to the agent per session.' },
        { text: 'Forward each MCP message through session/update', why: 'session/update carries the agent\'s progress to the editor, not MCP traffic.' },
        { text: 'Register the server as a language server', why: 'LSP serves language features, not tools.' },
        { text: 'It cannot: an ACP agent only sees files', why: 'mcpServers exists for exactly this.' },
      ],
    },
    {
      type: 'assign', title: 'Which protocol does the feature need?', section: '13.5', concepts: ['acp', 'lsp'],
      prompt: 'An editor is adding four features. Which protocol carries each?',
      cats: ['LSP', 'ACP', 'MCP'],
      items: [
        { text: 'A red underline on a type error', cat: 'LSP', why: 'A language server publishes diagnostics.' },
        { text: 'A panel that runs Claude Code on the open project', cat: 'ACP', why: 'The editor hosts a coding agent.' },
        { text: 'That agent reading the team\'s issue tracker', cat: 'MCP', why: 'Agent to tool.' },
        { text: 'The editor asking the person before the agent deletes a folder', cat: 'ACP', why: 'session/request_permission: the editor owns consent.' },
        { text: 'Go to definition', cat: 'LSP', why: 'A language feature.' },
      ],
    },
  ],
};
