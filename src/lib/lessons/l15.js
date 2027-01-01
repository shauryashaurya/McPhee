// Lesson 15: API styles, REST and OpenAPI, gRPC, GraphQL and events
const SPEC = 'Nothing here was recorded. The attributes follow CloudEvents 1.0.2, checked 2027-01-02.';

export default {
  title: 'API styles: REST, gRPC, GraphQL and events',
  track: 'Other protocols',
  acts: [
    {
      type: 'assign', title: 'OpenAPI, MCP or both?', section: '15.1', concepts: ['openapi', 'schema'],
      prompt: 'Which contract does each property belong to?',
      cats: ['OpenAPI', 'MCP', 'Both'],
      items: [
        { text: 'Schemas written in JSON Schema 2020-12', cat: 'Both', why: 'OpenAPI 3.1 and later use it; so do MCP tool schemas.' },
        { text: 'Discovered by the caller at run time with a list request', cat: 'MCP', why: 'tools/list; an OpenAPI document is usually read at build time.' },
        { text: 'Errors reported as HTTP status codes with free-form bodies', cat: 'OpenAPI', why: 'MCP separates protocol errors from isError results.' },
        { text: 'A unique operationId per operation', cat: 'OpenAPI', why: 'MCP tools have names, unique per server.' },
        { text: 'Cache lifetime and scope declared in the result', cat: 'MCP', why: 'ttlMs and cacheScope; REST uses HTTP caching headers.' },
      ],
    },
    {
      type: 'choice', title: 'Which kind of gRPC call?', section: '15.2', concepts: ['rpcstyles'],
      story: 'A factory gateway uploads a minute of sensor readings as a stream of messages, and the server answers once with a summary.',
      prompt: 'Which of gRPC\'s four kinds of call is this?',
      options: [
        { text: 'Client streaming', right: true, why: 'Many messages from the client, one response.' },
        { text: 'Server streaming', why: 'That is one request and many responses.' },
        { text: 'Unary', why: 'One request, one response.' },
        { text: 'Bidirectional streaming', why: 'Both sides stream; here the server answers once.' },
      ],
    },
    {
      type: 'choice', title: 'Wrapping a GraphQL API', section: '15.3', concepts: ['rpcstyles', 'trust'],
      story: 'The HR system has a GraphQL API covering employees, salaries and reviews. An agent needs to find who manages a given employee.',
      prompt: 'How do you expose it over MCP? Pick two.',
      options: [
        { text: 'A get_manager(employee_id) tool that runs one fixed query', right: true, why: 'The query, and so the data reachable, is decided by you.' },
        { text: 'Select only the fields the job needs in that query', right: true, why: 'Nothing about salaries reaches the model.' },
        { text: 'A run_query(query) tool that passes the model\'s query through', why: 'The whole schema, salaries included, one prompt injection away.' },
        { text: 'Return the schema introspection so the model can plan its own queries', why: 'Exploration is a cost and a data-exposure risk.' },
      ],
    },
    {
      type: 'code', title: 'Announce low stock as a CloudEvent', section: '15.4', concepts: ['events'], from: SPEC,
      task: 'Write toCloudEvent. It receives { id, warehouse, item, count } and returns a CloudEvent: the four required attributes, with source "/warehouse/<warehouse>" and type "com.example.stock.low", and data { item, count }.',
      name: 'toCloudEvent',
      start: `function toCloudEvent({ id, warehouse, item, count }) {
  return { id, source: warehouse, type: 'stock.low', data: { item, count } };
}
`,
      solution: `function toCloudEvent({ id, warehouse, item, count }) {
  return {
    specversion: '1.0', id, source: '/warehouse/' + warehouse,
    type: 'com.example.stock.low', data: { item, count },
  };
}
`,
      tests: [
        { label: 'Apples in Berlin', input: { id: 'evt-7731', warehouse: 'berlin', item: 'apple', count: 4 },
          want: { specversion: '1.0', id: 'evt-7731', source: '/warehouse/berlin', type: 'com.example.stock.low', data: { item: 'apple', count: 4 } } },
        { label: 'Pears in Lyon', input: { id: 'evt-7732', warehouse: 'lyon', item: 'pear', count: 0 },
          want: { specversion: '1.0', id: 'evt-7732', source: '/warehouse/lyon', type: 'com.example.stock.low', data: { item: 'pear', count: 0 } } },
      ],
    },
    {
      type: 'assign', title: 'Choose the connection', section: '15.5', concepts: ['choosemech', 'stack', 'fit'],
      prompt: 'An insurer is connecting its systems. What should carry each connection?',
      cats: ['MCP', 'gRPC or REST directly', 'Events', 'A2A'],
      items: [
        { text: 'The claims assistant checks a policy\'s cover', cat: 'MCP', why: 'An agent calling a described capability.' },
        { text: 'The quote engine calls the rating service on every web request', cat: 'gRPC or REST directly', why: 'Fixed contract, high volume, services you own.' },
        { text: '"Claim approved" must reach payments, the CRM and the fraud team', cat: 'Events', why: 'A fact announced to many listeners.' },
        { text: 'A loss adjuster firm\'s agent takes over the assessment of a flood claim', cat: 'A2A', why: 'A whole job delegated to an agent another company runs.' },
        { text: 'A partner developer integrates quotes into their comparison site', cat: 'gRPC or REST directly', why: 'A public API: REST with an OpenAPI document.' },
      ],
    },
    {
      type: 'choice', title: 'Give the agent kubectl?', section: '15.5', concepts: ['choosemech', 'scope'],
      story: 'An operations agent must restart a stuck deployment in one namespace. A teammate proposes giving it a shell with kubectl and the cluster admin config, "so we do not have to build anything".',
      prompt: 'What is the trade-off, and what do you choose?',
      options: [
        { text: 'A restart_deployment(name) MCP tool scoped to that namespace with its own narrow credential', right: true, why: 'A direct CLI gives the agent everything the credential allows; the tool gives it one action.' },
        { text: 'The shell, with "only restart deployments" in the system prompt', why: 'A prompt rule is followed most of the time, not always (lesson 9.5).' },
        { text: 'The shell, because CLIs are always faster than MCP', why: 'Latency is not the binding constraint here; privilege is.' },
        { text: 'An A2A task to the cluster', why: 'A cluster is not an agent.' },
      ],
    },
  ],
};
