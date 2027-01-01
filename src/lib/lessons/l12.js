// Lesson 12: MCP as a general integration protocol, used by plain programs as well as agents
import { stations } from '../data.js';

// The recorded tools/call from the primitives workstation, split into headers and body
const sent = stations.primitives.runs['0'].steps[0][1];
const [head, json] = sent.split('\n\n');
const recorded = {
  headers: Object.fromEntries(head.split('\n').map((l) => l.split(': '))),
  body: JSON.parse(json),
};
// The same request for another tool and id, built by the rule the recording shows
const other = structuredClone(recorded);
other.headers['mcp-name'] = 'get_price';
other.body.id = 7;
other.body.params.name = 'get_price';
other.body.params.arguments = { symbol: 'ACME' };

export default {
  title: 'MCP as a general integration protocol',
  track: 'Beyond agents',
  acts: [
    {
      type: 'assign', title: 'Who decides what to call?', section: '12.1', concepts: ['nomodel'],
      prompt: 'Every one of these programs talks to an MCP server. In which is the call chosen by a model, and in which by the program itself?',
      cats: ['The program decides', 'A model decides'],
      items: [
        { text: 'A nightly job calls count_stock for every item in the catalogue', cat: 'The program decides', why: 'A fixed loop over known arguments; no model needed.' },
        { text: 'A CI pipeline calls run_checks on every pull request', cat: 'The program decides', why: 'Same call, same trigger, every time.' },
        { text: 'A dashboard reads the resource prices://today every minute', cat: 'The program decides', why: 'The application chooses resources (lesson 5).' },
        { text: 'A support assistant decides whether to call lookup_order', cat: 'A model decides', why: 'The model chooses tools from their descriptions.' },
        { text: 'An agent picks between search_docs and search_tickets', cat: 'A model decides', why: 'Which tool fits the question is the model\'s choice.' },
      ],
    },
    {
      type: 'code', title: 'A tools/call request from plain code', section: '12.2', concepts: ['nomodel', 'transport'],
      task: 'Write toolsCall. It receives { id, name, args } and returns { headers, body }: the HTTP headers and the JSON-RPC body of a tools/call over Streamable HTTP in 2026-07-28, exactly as the recorded request above. Header names are lower case.',
      name: 'toolsCall',
      start: `// Return { headers: {...}, body: {...} } for one tools/call
function toolsCall({ id, name, args }) {
  return {
    headers: { 'mcp-method': 'tools/call' },
    body: { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } },
  };
}
`,
      solution: `function toolsCall({ id, name, args }) {
  const version = '2026-07-28';
  return {
    headers: { 'mcp-protocol-version': version, 'mcp-method': 'tools/call', 'mcp-name': name },
    body: {
      jsonrpc: '2.0', id, method: 'tools/call',
      params: {
        name, arguments: args,
        _meta: {
          'io.modelcontextprotocol/protocolVersion': version,
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    },
  };
}
`,
      tests: [
        { label: 'count_stock, as recorded', input: { id: 1, name: 'count_stock', args: { item: 'apple' } }, want: recorded },
        { label: 'get_price with id 7', input: { id: 7, name: 'get_price', args: { symbol: 'ACME' } }, want: other },
      ],
    },
    {
      type: 'choice', title: 'Five teams want the inventory system', section: '12.3', concepts: ['adapter'],
      story: 'The warehouse system has a database and no API. The support assistant, a reorder job, the finance dashboard, an IDE agent and a partner service all need stock levels and the ability to reserve items.',
      prompt: 'What do you build?',
      options: [
        { text: 'One MCP server over Streamable HTTP with a few tools and a stock resource, used by all five', right: true, why: 'Wrapped once, self-describing, and stateless behind a load balancer.' },
        { text: 'A client library for each team', why: 'Five integrations to keep in step, none usable by an agent without more work.' },
        { text: 'Read access to the database for every team', why: 'No contract, no validation, and every consumer couples to the table layout.' },
        { text: 'A separate MCP server per consumer', why: 'The same logic five times; the point of the protocol is one server for many clients.' },
      ],
    },
    {
      type: 'code', title: 'Draft a tool from an OpenAPI operation', section: '12.4', concepts: ['wrapapi', 'schema'],
      task: 'Write opToTool. It receives one OpenAPI operation with operationId, summary and parameters (each { name, required, schema }). Return an MCP tool: name from operationId, description from summary, and an inputSchema of type object whose properties are the parameters\' schemas and whose required list names the required ones, in order.',
      name: 'opToTool',
      start: `function opToTool(op) {
  const properties = {};
  for (const p of op.parameters) properties[p.name] = p.schema;
  return { name: op.summary, description: op.summary, inputSchema: { type: 'object', properties } };
}
`,
      solution: `function opToTool(op) {
  const properties = {};
  for (const p of op.parameters) properties[p.name] = p.schema;
  const required = op.parameters.filter((p) => p.required).map((p) => p.name);
  return { name: op.operationId, description: op.summary, inputSchema: { type: 'object', properties, required } };
}
`,
      tests: [
        { label: 'One required parameter',
          input: { operationId: 'get_invoice', summary: 'Get one invoice by its number', parameters: [{ name: 'number', required: true, schema: { type: 'string' } }] },
          want: { name: 'get_invoice', description: 'Get one invoice by its number', inputSchema: { type: 'object', properties: { number: { type: 'string' } }, required: ['number'] } } },
        { label: 'An optional filter',
          input: { operationId: 'list_invoices', summary: 'List invoices for a customer', parameters: [{ name: 'customer', required: true, schema: { type: 'string' } }, { name: 'status', required: false, schema: { enum: ['open', 'paid'] } }] },
          want: { name: 'list_invoices', description: 'List invoices for a customer', inputSchema: { type: 'object', properties: { customer: { type: 'string' }, status: { enum: ['open', 'paid'] } }, required: ['customer'] } } },
      ],
    },
    {
      type: 'choice', title: '45 operations, first draft', section: '12.4', concepts: ['wrapapi', 'describe'],
      story: 'You generated one tool per operation from a billing API\'s OpenAPI document: 45 tools. The assistant calls list_invoices, then get_invoice for each, then get_customer, to answer "what does ACME owe?".',
      prompt: 'Which changes make it better? Pick two.',
      options: [
        { text: 'Add an outstanding_balance(customer) tool that does the lookups inside the server', right: true, why: 'Design tools around jobs: one call instead of many.' },
        { text: 'Rewrite the generated descriptions for the reader: what each tool is for and when to use another', right: true, why: 'Summaries written for API developers rarely tell a caller which tool to pick.' },
        { text: 'Replace them all with call_api(method, path, body)', why: 'No schema, no validation, and the whole API in one tool.' },
        { text: 'Keep all 45: more tools means more capability', why: 'Many overlapping tools make choosing harder, for models and people.' },
      ],
    },
    {
      type: 'assign', title: 'Which extension?', section: '12.5', concepts: ['adapter'],
      prompt: 'Each integration needs one opt-in extension. Which?',
      cats: ['Tasks', 'OAuth Client Credentials', 'Events', 'Server Cards', 'MCP Apps'],
      items: [
        { text: 'A reconciliation report that takes twenty minutes', cat: 'Tasks', why: 'A durable handle to poll, instead of a long-held request.' },
        { text: 'A cron job that calls the server with no person signed in', cat: 'OAuth Client Credentials', why: 'Machine-to-machine access (lesson 16).' },
        { text: 'A service that wants to be told when an upstream order ships', cat: 'Events', why: 'Subscribe by polling, push or webhook.' },
        { text: 'An internal catalogue showing each server\'s metadata before anyone connects', cat: 'Server Cards', why: 'Metadata readable before connecting.' },
        { text: 'A date-range picker shown inside the conversation', cat: 'MCP Apps', why: 'A server-provided interactive UI.' },
      ],
    },
    {
      type: 'assign', title: 'MCP or something else?', section: '12.6', concepts: ['fit'],
      prompt: 'For each connection, what fits best?',
      cats: ['MCP', 'gRPC or REST directly', 'A data pipeline or broker', 'A2A'],
      items: [
        { text: 'An agent looks up one customer\'s open tickets', cat: 'MCP', why: 'Discovered and called at run time, with a schema.' },
        { text: 'The pricing service is called 3,000 times a second by the checkout service', cat: 'gRPC or REST directly', why: 'A fixed contract between services you own; discovery adds nothing.' },
        { text: 'Forty million order rows copied to the data warehouse each night', cat: 'A data pipeline or broker', why: 'Bulk data does not belong in JSON tool results.' },
        { text: '"Order shipped" announced to six teams that each react differently', cat: 'A data pipeline or broker', why: 'Fan-out with delivery guarantees is a broker\'s job.' },
        { text: 'Your assistant hands a partner\'s agent the job of arranging a customs clearance', cat: 'A2A', why: 'A goal delegated to an agent you do not run (lesson 14).' },
      ],
    },
  ],
};
