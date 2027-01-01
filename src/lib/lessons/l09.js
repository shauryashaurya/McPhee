// Lesson 9: hosts, agents and many servers
const CHOICE_SIM = 'The tools/list behind this scenario is recorded. The Claude API replies are simulated from Anthropic\'s tool use documentation, checked 2027-01-01.';
const SCOPE_SIM = 'No model ran. The outcomes follow Anthropic\'s guidance: an agent with many similar tools selects less reliably, and one with tools outside its role tends to use them.';

export default {
  title: 'Hosts, agents and many servers',
  acts: [
    {
      type: 'predict', title: 'Two tools called search', section: '9.1', concepts: ['gateway'],
      ref: { id: 'gateway', run: '0' },
      prompt: 'Servers docs and tickets each list a tool named search. The host merges the lists into one map keyed by tool name. How many search tools can the model reach?',
      options: [
        { text: 'One', right: true, why: 'The second server\'s entry silently replaced the first.' },
        { text: 'Two', why: 'Only if the names are prefixed with the server.' },
        { text: 'None: the host reports a conflict', why: 'A plain map does not report anything.' },
      ],
      reason: {
        prompt: 'Whose job is it to keep both?',
        options: [
          { text: 'The host\'s: names are unique per server only, so it prefixes them and keeps a map back to the server', right: true, why: 'Prefix with an id you assigned, not serverInfo.name, which need not be unique.' },
          { text: 'The servers\': they must choose globally unique names', why: 'The spec only asks for uniqueness within one server.' },
        ],
      },
    },
    {
      type: 'code', title: 'Merge tool lists without losing any', section: '9.1', concepts: ['gateway'],
      task: 'Write mergeTools. It receives the tool names each server listed, keyed by the server id the host assigned. Return a map from the name the model will see, server id and tool joined by a dot, to the server and the original tool name, so each call can be routed back.',
      name: 'mergeTools',
      start: `// lists: { serverId: ["tool", ...], ... }
// Return { "serverId.tool": { server: "serverId", tool: "tool" }, ... }
function mergeTools(lists) {
  const out = {};
  for (const [server, tools] of Object.entries(lists)) {
    for (const tool of tools) out[tool] = { server, tool };
  }
  return out;
}
`,
      solution: `function mergeTools(lists) {
  const out = {};
  for (const [server, tools] of Object.entries(lists)) {
    for (const tool of tools) out[server + '.' + tool] = { server, tool };
  }
  return out;
}
`,
      tests: [
        { label: 'Two servers with a search tool keep both', input: { docs: ['search'], tickets: ['search', 'create_ticket'] },
          want: { 'docs.search': { server: 'docs', tool: 'search' }, 'tickets.search': { server: 'tickets', tool: 'search' }, 'tickets.create_ticket': { server: 'tickets', tool: 'create_ticket' } } },
        { label: 'A server with no tools adds nothing', input: { empty: [], docs: ['search'] }, want: { 'docs.search': { server: 'docs', tool: 'search' } } },
      ],
    },
    {
      type: 'choice', title: 'The model must look up the customer first', section: '9.2', concepts: ['choice', 'describe'],
      simulated: CHOICE_SIM,
      story: 'Every support conversation on Claude Opus 5.6 must start with get_customer. A teammate sets tool_choice to {"type": "tool", "name": "get_customer"} and the API answers HTTP 400: "tool_choice: type \\"tool\\" and \\"any\\" are not supported for this model."',
      prompt: 'What do you do instead? Pick two.',
      options: [
        { text: 'Use tool_choice auto, and say in the prompt and in get_customer\'s description that it is called first', right: true, why: 'On models that reject forced use, steer with instructions and descriptions.' },
        { text: 'Check stop_reason is "tool_use" and the tool is get_customer before continuing; mark the tool strict: true so its input matches the schema', right: true, why: 'Verify in code what you can no longer force.' },
        { text: 'Switch to tool_choice any', why: 'any is rejected on the same models.' },
        { text: 'Use tool_choice none on the first turn', why: 'none forbids tool calls entirely.' },
      ],
    },
    {
      type: 'assign', title: 'Give each agent its tools', section: '9.3', concepts: ['scope'],
      simulated: SCOPE_SIM,
      prompt: 'A coordinator delegates to a search agent and a synthesis agent that writes the report. Which agent should be able to call each tool?',
      cats: ['Search agent', 'Synthesis agent', 'Neither: the coordinator keeps it'],
      items: [
        { text: 'web_search', cat: 'Search agent', why: 'With web_search in reach, a synthesis agent starts searching instead of writing.' },
        { text: 'fetch_page', cat: 'Search agent', why: 'Part of finding sources.' },
        { text: 'write_section', cat: 'Synthesis agent', why: 'Its job.' },
        { text: 'verify_fact, a narrow check of one date or name', cat: 'Synthesis agent', why: 'Without it, every small check goes back through the coordinator and costs a round trip.' },
        { text: 'publish_report', cat: 'Neither: the coordinator keeps it', why: 'A final, visible action belongs with the agent that owns the outcome, ideally behind approval.' },
      ],
    },
    { type: 'hands', kind: 'config', title: 'Make a shared .mcp.json safe to commit', section: '9.4', concepts: ['config'] },
    { type: 'hands', kind: 'hooks', title: 'Enforce a refund limit in code', section: '9.5', concepts: ['hooks'] },
    {
      type: 'choice', title: 'Where the rule lives', section: '9.5', concepts: ['hooks', 'trust'],
      story: 'Compliance says: no refund over 500 without a supervisor. The agent has mcp__payments__refund. Today the rule is a sentence in the system prompt, and last week one refund of 900 went through.',
      prompt: 'Where do you enforce it? Pick two.',
      options: [
        { text: 'A PreToolUse hook on mcp__payments__refund that denies amounts over 500 with a reason', right: true, why: 'It runs before every call, whatever the model decided.' },
        { text: 'A check in the payments server itself', right: true, why: 'Defence in depth: other clients may call it too.' },
        { text: 'Repeat the rule in capitals in the system prompt', why: 'A prompt rule is followed most of the time, not always.' },
        { text: 'Set destructiveHint: true on the refund tool', why: 'An annotation describes; it enforces nothing.' },
      ],
    },
  ],
};
