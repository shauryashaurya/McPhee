// Lesson 1: who talks to whom
import { tool, call, read } from '../logic/wire.js';
import { SHOP } from './servers.js';

export default {
  title: 'Who talks to whom',
  acts: [
    {
      type: 'assign', title: 'Follow one question through the roles', section: '1.1', concepts: ['roles'],
      prompt: 'A person asks "How many apples are in stock?" Who does each step?',
      cats: ['Person', 'Host', 'Model', 'Client', 'Server'],
      items: [
        { text: 'Asks the question', cat: 'Person', why: 'The person only talks to the host application.' },
        { text: 'Sends tools/list to the shop server and receives the definition of count_stock', cat: 'Client', why: 'The client is the connector the host created for this one server. It is the only party that sends MCP messages.' },
        { text: 'Puts the tool definition into the model\'s context, next to the question', cat: 'Host', why: 'The host decides what the model sees. The server never talks to the model.' },
        { text: 'Proposes a call: count_stock with {"item": "apple"}', cat: 'Model', why: 'The model can only propose a call. It has no connection to any server.' },
        { text: 'Decides whether the call may run, and may ask the person first', cat: 'Host', why: 'Consent and policy live in the host. This is where a dangerous call can be stopped.' },
        { text: 'Sends tools/call over the wire', cat: 'Client', why: 'The host\'s client sends it, on the host\'s decision, not the model\'s.' },
        { text: 'Runs count_stock and returns 4', cat: 'Server', why: 'The server exposes capabilities and runs them.' },
        { text: 'Writes the answer: there are 4 apples', cat: 'Model', why: 'The host gives the result to the model, which writes the reply.' },
      ],
    },
    {
      type: 'assign', title: 'Name the shape of each message', section: '1.3', concepts: ['jsonrpc'],
      prompt: 'Every MCP message is one of four JSON-RPC shapes. Name each one. All six were recorded from real servers.',
      cats: ['Request', 'Result response', 'Error response', 'Notification'],
      items: [
        { code: true, text: '{"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "count_stock", ...}}', cat: 'Request', why: 'It has an id and a method: it expects exactly one answer with the same id.' },
        { code: true, text: '{"jsonrpc": "2.0", "id": 1, "result": {"content": [{"text": "4", "type": "text"}], ...}}', cat: 'Result response', why: 'It repeats the request id and carries result.' },
        { code: true, text: '{"jsonrpc": "2.0", "id": 1, "error": {"code": -32601, "message": "Method not found"}}', cat: 'Error response', why: 'It repeats the id and carries error with a code and a message.' },
        { code: true, text: '{"jsonrpc": "2.0", "method": "notifications/progress", "params": {"progressToken": "p1", "progress": 1}}', cat: 'Notification', why: 'A method but no id: nothing answers it.' },
        { code: true, text: '{"jsonrpc": "2.0", "error": {"code": -32700, "message": "Parse error"}, "id": null}', cat: 'Error response', why: 'An error whose id is null: the server could not read the request, so it had no id to repeat.' },
        { code: true, text: '{"jsonrpc": "2.0", "method": "notifications/tools/list_changed", "params": {...}}', cat: 'Notification', why: 'No id again. Change notifications are never answered.' },
      ],
    },
    {
      type: 'lab', title: 'Talk to a real server', section: '1.3', concepts: ['jsonrpc', 'primitives'],
      server: SHOP,
      intro: 'This is the shop server from the chapter, running on the TypeScript SDK in your browser. Edit a request, send it, and read the reply. Reach each goal below.',
      presets: [
        { label: 'tools/call count_stock', c: tool('count_stock', { item: 'apple' }), py: { id: 'primitives', run: '0' } },
        { label: 'tools/list', c: call('tools/list'), py: { id: 'roles', run: '1' } },
        { label: 'resources/read', c: read('catalog://items'), py: { id: 'primitives', run: '1' } },
        { label: 'prompts/get', c: call('prompts/get', { name: 'restock', arguments: { item: 'apple' } }), py: { id: 'primitives', run: '2' } },
      ],
      goals: [
        { text: 'Call count_stock for pears and get a result.', expect: { status: 200, outcome: 'A result' }, solve: tool('count_stock', { item: 'pear' }) },
        { text: 'Make the server answer "Method not found".', hint: 'Change the method to one that does not exist, in the body and in the mcp-method header.', expect: { code: -32601 }, solve: call('tools/destroy') },
        { text: 'Send a notification and see that nothing answers it.', hint: 'Remove the id and use the method notifications/cancelled with params {"requestId": 7}.', expect: { status: 202 }, solve: { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'notifications/cancelled' }, body: { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 7, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } } } },
        { text: 'Send a body that is not valid JSON, and see which id comes back.', hint: 'Delete the closing braces.', expect: { code: -32700 }, solve: { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' }, raw: '{"jsonrpc": "2.0", "id": 1,' } },
        { text: 'Get the restock prompt for pears.', expect: { contains: 'Write a restock note for pear' }, solve: call('prompts/get', { name: 'restock', arguments: { item: 'pear' } }) },
      ],
    },
    {
      type: 'assign', title: 'Tool, resource or prompt?', section: '1.4', concepts: ['primitives'],
      prompt: 'The three primitives differ by who chooses to use them. Which fits each case?',
      cats: ['Tool', 'Resource', 'Prompt'],
      items: [
        { text: 'A person picks "Summarise this week\'s incidents" from a slash-command menu', cat: 'Prompt', why: 'A person starts it on purpose.' },
        { text: 'The model decides, mid-task, to look up the status of an order', cat: 'Tool', why: 'The model chooses it while working.' },
        { text: 'The editor attaches the project\'s database schema before the conversation starts', cat: 'Resource', why: 'The application chooses what to attach. Reading it changes nothing.' },
        { text: 'Issue a refund', cat: 'Tool', why: 'An action with side effects is a tool, so the host can ask before it runs.' },
        { text: 'A read-only product catalogue the host attaches once', cat: 'Resource', why: 'Data the application loads up front, identified by a URI.' },
        { text: 'A "review this pull request against our checklist" template', cat: 'Prompt', why: 'A reusable task a person starts; the server returns messages for the conversation.' },
      ],
    },
    {
      type: 'debug', title: 'Why did nothing come back?', section: '1.3', concepts: ['jsonrpc'],
      story: 'A client library sends this message and then waits for the reply, with a 30-second timeout. Every time, it times out. This exchange was recorded.',
      ref: { id: 'jsonrpc', run: '2' },
      prompt: 'Click the line of the request that explains why no reply will ever come.',
      mark: '"method": "notifications/cancelled"',
      markWhy: 'There is no "id" line at all, and the method is a notification. A notification is never answered; the HTTP 202 with an empty body is all the client gets.',
      diagnose: {
        prompt: 'What should the client library do?',
        options: [
          { text: 'Never wait for a reply to a notification', right: true, why: 'Notifications have no id, so no response can be matched to them.' },
          { text: 'Retry the notification until the server answers', why: 'It will never answer: that is what makes it a notification.' },
          { text: 'Raise the timeout to 120 seconds', why: 'No timeout is long enough for a reply that does not exist.' },
          { text: 'Add "id": null to the message', why: 'An id of null is not a valid request id. To get an answer, send a request with a real id.' },
        ],
      },
    },
    {
      type: 'choice', title: 'Spot the misconception', section: '1.1', concepts: ['roles'],
      story: 'A design document says: "When the user asks a question, the model connects to our MCP server and calls the tools it needs."',
      prompt: 'What is wrong, and why does it matter?',
      options: [
        { text: 'The model never connects to a server. It proposes calls; the host decides and its client sends them, so only the host can stop a harmful call.', right: true, why: 'This is why consent and hooks live in the host (lessons 8 and 9).' },
        { text: 'Nothing is wrong: modern models connect to MCP servers directly.', why: 'No party but the client talks to a server. The model sees definitions the host gives it.' },
        { text: 'The server connects to the model, not the other way round.', why: 'The server never talks to the model either. Both are separated by the host.' },
        { text: 'The user connects to the server through the model.', why: 'The person talks only to the host application.' },
      ],
    },
  ],
};
