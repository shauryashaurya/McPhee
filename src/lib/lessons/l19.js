// Lesson 19: architect check, scenarios across lessons 12 to 18
export default {
  title: 'Architect check',
  track: 'Production',
  noFlows: true,
  acts: [
    {
      type: 'choice', title: 'Three consumers, one system', section: '19.2', concepts: ['adapter', 'choosemech'],
      story: 'A logistics firm wants its shipment-tracking system used by its customer assistant, a partner\'s agent that books onward transport, and a nightly SLA report. The assistant and report are internal; the partner is another company.',
      prompt: 'Which design fits? (Lessons 12, 14)',
      options: [
        { text: 'One MCP server for tracking, used by the assistant and the report; an A2A agent of your own that accepts booking tasks from the partner and uses the same server', right: true, why: 'Tools for callers you control; a task interface where another company delegates a goal.' },
        { text: 'Give the partner\'s agent direct access to your MCP server\'s tools', why: 'It then drives your internal process step by step, with your tools\' privileges.' },
        { text: 'Three separate REST APIs', why: 'Three integrations of the same logic, none self-describing for agents.' },
        { text: 'One A2A agent for all three, including the report', why: 'A nightly fixed query does not need an agent to plan it.' },
      ],
    },
    {
      type: 'choice', title: 'The assistant reorders twice', section: '19.2', concepts: ['reliable', 'gates'],
      story: 'A procurement agent calls place_order. Under load the gateway returns 504 after the supplier has already accepted the order, the client retries, and duplicate orders arrive. Orders over 10,000 also need a manager\'s approval, which today is a sentence in the prompt.',
      prompt: 'Which two changes? (Lessons 17, 18)',
      options: [
        { text: 'An idempotency key per intended order, created before the first attempt and honoured by place_order', right: true, why: 'Retries become safe, whatever the timeouts do.' },
        { text: 'A PreToolUse hook that requires approval for orders over 10,000', right: true, why: 'An irreversible, high-stakes step gets a deterministic gate.' },
        { text: 'Longer gateway timeouts', why: 'Fewer duplicates, same mechanism.' },
        { text: 'Approval on every place_order call', why: 'Stalls the acceptable-risk orders without need.' },
      ],
    },
    {
      type: 'choice', title: 'Who can reach the ledger?', section: '19.2', concepts: ['ema', 'leastpriv', 'm2m'],
      story: 'A bank rolls out agents to 8,000 staff. Finance staff may use the ledger server; nobody else may. A nightly job also reconciles the ledger. Today everyone shares one service token stored in a wiki.',
      prompt: 'Which design? (Lesson 16)',
      options: [
        { text: 'Enterprise-Managed Authorization with the finance group as policy for people, and client credentials with a JWT assertion for the job', right: true, why: 'People get per-user tokens decided by the IdP; the job gets its own machine credential.' },
        { text: 'Keep the shared token but move it to a secrets manager', why: 'Better storage, same problem: no per-person access or audit.' },
        { text: 'Give every employee their own client secret', why: 'Secrets for people replace sign-in with something worse.' },
        { text: 'Let the ledger server trust any token signed by the IdP', why: 'It must check its own audience; a token for another server must be refused.' },
      ],
    },
    {
      type: 'choice', title: 'A silent regression', section: '19.2', concepts: ['observe', 'evals'],
      story: 'After a model upgrade, an insurance agent began approving claims above its limit about 2% of the time. Errors and latency were unchanged; the release evaluation checked only whether the agent produced a decision.',
      prompt: 'Which two would have caught it before or soon after release? (Lesson 17)',
      options: [
        { text: 'Release evaluations that score decisions against policy, several runs per case, on the new model version', right: true, why: 'The success criterion comes from the business outcome, and variance needs repeats.' },
        { text: 'An audit log of approve_claim calls with amounts, and an alert on approvals over the limit', right: true, why: 'The failure was visible in the calls, not in the error rate.' },
        { text: 'A lower error-rate alert threshold', why: 'There were no errors.' },
        { text: 'Pinning the old model forever', why: 'Deprecation timelines end; migration needs re-baselined evaluations.' },
      ],
    },
    {
      type: 'choice', title: 'A coding agent in every editor', section: '19.2', concepts: ['acp', 'rollout'],
      story: 'A company standardises on one coding agent across three editors, and wants it to use only the company\'s approved MCP servers.',
      prompt: 'Which combination? (Lessons 13, 18)',
      options: [
        { text: 'Editors host the agent over ACP; the agent\'s managed configuration sets the approved servers and forbids others', right: true, why: 'ACP makes the agent portable across editors; managed settings keep the server list central.' },
        { text: 'Write an LSP server that runs the agent', why: 'LSP serves language features, not agents.' },
        { text: 'Let each editor plugin choose MCP servers', why: 'Three places to enforce one policy.' },
        { text: 'Put the approved list in the system prompt', why: 'Configuration, not a prompt, decides which servers load.' },
      ],
    },
    {
      type: 'choice', title: 'The research agent with a mailbox', section: '19.2', concepts: ['injection', 'leastpriv'],
      story: 'A research agent browses the web, reads the company wiki through MCP, and has send_email so it can deliver its reports.',
      prompt: 'What is the main risk, and the control? (Lesson 18)',
      options: [
        { text: 'A web page can instruct it to email wiki content out; deliver reports to a fixed address, or move sending to a gated step', right: true, why: 'Untrusted content, private data and a way out in one context: remove the way out.' },
        { text: 'The wiki server could be slow; add a cache', why: 'A performance concern, not the risk described.' },
        { text: 'Too many tools; merge them', why: 'The number of tools is not the risk.' },
        { text: 'None: the agent only reads', why: 'send_email is a write with an external destination.' },
      ],
    },
    {
      type: 'choice', title: 'Publish or wrap?', section: '19.2', concepts: ['wrapapi', 'openapi', 'fit'],
      story: 'A retailer has a well-documented public REST API used by 300 partners, and now wants its own shopping assistant to use the same capabilities.',
      prompt: 'What do you do? (Lessons 12, 15)',
      options: [
        { text: 'Keep the REST API and OpenAPI document for partners, and build a small MCP server over it with a few job-shaped tools for the assistant', right: true, why: 'Each contract serves its audience; the MCP server is a thin layer.' },
        { text: 'Replace the REST API with MCP for everyone', why: 'Partners\' tooling, caching and gateways are built on REST.' },
        { text: 'Generate one MCP tool per REST operation and stop there', why: 'A first draft; trim and shape it around jobs.' },
        { text: 'Let the assistant call the REST API through a generic http_request tool', why: 'No schemas, no limits, the whole API reachable.' },
      ],
    },
    {
      type: 'choice', title: 'Residency, features and hosting', section: '19.2', concepts: ['compliance', 'controlplane'],
      story: 'A European insurer must keep all model inputs in its cloud provider\'s EU region. Product wants new Claude features as soon as they ship. The platform team would like the agent loop hosted for them.',
      prompt: 'Which statement is right? (Lesson 18)',
      options: [
        { text: 'Residency is binding: deploy on the surface inside the insurer\'s cloud and region, and accept feature lag and owning the agent runtime', right: true, why: 'A hard constraint decides; the trade-offs follow from it.' },
        { text: 'Use the first-party API with zero data retention', why: 'Retention is not location.' },
        { text: 'All three can be met without trade-offs', why: 'The surface constrains both features and hosted runtimes.' },
        { text: 'Host the MCP servers in the EU and the model anywhere', why: 'The model inputs are the data in question.' },
      ],
    },
  ],
};
