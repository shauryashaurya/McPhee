// Lesson 10: long work and migration
import { tool } from '../logic/wire.js';
import { SHOP } from './servers.js';

const legacy = (method, params, id = 1) => ({ headers: { 'mcp-protocol-version': '2025-11-25' }, body: { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) } });
const init = { headers: {}, body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'old', version: '1' } } } };
const TASKS_SIM = 'Simulated from the Tasks extension overview: the Python SDK 2.4.1 has no Tasks implementation, so no server produced these steps.';

export default {
  title: 'Long work and migration',
  acts: [
    {
      type: 'order', title: 'The life of a task', section: '10.1', concepts: ['tasks'],
      simulated: TASKS_SIM,
      prompt: 'A report takes ten minutes and needs one answer from the person halfway. Put the Tasks extension steps in order.',
      items: [
        { text: 'Client sends tools/call, declaring io.modelcontextprotocol/tasks in its capabilities' },
        { text: 'Server creates the task durably, then answers resultType "task" with a taskId and pollIntervalMs' },
        { text: 'Client waits pollIntervalMs and calls tasks/get: status working' },
        { text: 'tasks/get returns status input_required with an inputRequests map' },
        { text: 'Client sends tasks/update with the inputResponses' },
        { text: 'tasks/get returns status completed, with the result the call would have returned' },
      ],
    },
    {
      type: 'assign', title: 'What replaced it?', section: '10.2', concepts: ['migrate'],
      prompt: 'Each item is from 2025-11-25 or earlier. What replaces it in 2026-07-28?',
      cats: ['_meta on every request', 'Handles passed as tool arguments', 'input_required and a retry', 'subscriptions/listen', 'A new request with a new id', 'Tasks extension with tasks/get'],
      items: [
        { text: 'initialize and notifications/initialized', cat: '_meta on every request', why: 'Version and capabilities travel with each request.' },
        { text: 'State kept per Mcp-Session-Id', cat: 'Handles passed as tool arguments', why: 'Sessions were removed; state is named explicitly.' },
        { text: 'The server sending elicitation/create in the middle of a call', cat: 'input_required and a retry', why: 'Multi round-trip requests replace server-initiated requests.' },
        { text: 'resources/subscribe and the HTTP GET stream', cat: 'subscriptions/listen', why: 'One opted-in notification stream.' },
        { text: 'Resuming a broken stream with Last-Event-ID', cat: 'A new request with a new id', why: 'Resumption was removed.' },
        { text: 'tasks/result blocking until done', cat: 'Tasks extension with tasks/get', why: 'Tasks moved to an extension that polls.' },
      ],
    },
    {
      type: 'lab', title: 'Serve an old client', section: '10.3', concepts: ['migrate'],
      server: SHOP,
      intro: 'The shop server on TypeScript, with no migration code. Send it requests the way a 2025-11-25 client would, and compare with the recorded Python server.',
      presets: [
        { label: 'Old initialize', c: init, py: { id: 'migrate', run: '1' } },
        { label: 'Old tools/list, no initialize', c: legacy('tools/list'), py: { id: 'migrate', run: '2' } },
        { label: 'New request with Mcp-Session-Id', c: tool('count_stock', { item: 'apple' }, { headers: { 'mcp-session-id': 'abc' } }), py: { id: 'migrate', run: '3' } },
      ],
      goals: [
        { text: 'Get an old-style initialize answered with protocolVersion 2025-11-25.', expect: { status: 200, contains: '"protocolVersion":"2025-11-25"' }, solve: init },
        { text: 'Send an old tools/list without initialize and see whether this SDK serves it.', after: 'TypeScript served it as stateless legacy traffic. The Python server refused it with -32600 "Missing session ID" (recorded). Test your old clients against the SDK you actually run.', expect: { status: 200, contains: 'count_stock' }, solve: legacy('tools/list') },
        { text: 'Send a modern request with a stray mcp-session-id header and get it served.', expect: { status: 200, outcome: 'A result' }, solve: tool('count_stock', { item: 'apple' }, { headers: { 'mcp-session-id': 'abc' } }) },
      ],
    },
    {
      type: 'choice', title: 'Ten minutes of work', section: '10.1', concepts: ['tasks', 'progress'],
      simulated: TASKS_SIM,
      story: 'A tool builds a report that takes about ten minutes. Clients sit behind proxies with 60-second timeouts, and people close their laptops.',
      prompt: 'What should the server do?',
      options: [
        { text: 'Offer a task to clients that declare the Tasks extension, and return the ordinary result to those that do not', right: true, why: 'A task id survives reconnects; a server must never hand a task to a client that did not opt in.' },
        { text: 'Stream progress notifications so the connection stays alive', why: 'Progress needs the request to stay open for ten minutes, through every proxy.' },
        { text: 'Return a task to every client', why: 'Only to clients that declared the extension.' },
        { text: 'Return input_required every minute until the report is ready', why: 'input_required asks for input; it is not a wait mechanism.' },
      ],
    },
    {
      type: 'choice', title: 'Replacing sampling', section: '10.4', concepts: ['migrate'],
      story: 'Your server used sampling/createMessage to have the client\'s model summarise a document in the middle of a tool call. Sampling is deprecated in 2026-07-28.',
      prompt: 'What do you build for new clients?',
      options: [
        { text: 'Call an LLM provider\'s API from the server directly', right: true, why: 'The deprecation notice names this as the migration.' },
        { text: 'Send sampling/createMessage as a server-initiated request', why: 'Server-initiated requests are no longer supported at all.' },
        { text: 'Ask the person to paste a summary with elicitation', why: 'That moves the model\'s work to the person.' },
        { text: 'Log the document and let the host summarise it', why: 'Logging is deprecated too, and logs are not a data channel.' },
      ],
    },
  ],
};
