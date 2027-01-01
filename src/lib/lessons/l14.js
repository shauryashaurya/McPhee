// Lesson 14: agent to agent, A2A and AG-UI
const SPEC = 'Nothing here was recorded. The shapes follow the A2A 1.0.0 specification, checked 2027-01-02.';

const card = (...bindings) => ({
  name: 'Visa agent',
  supportedInterfaces: bindings.map((b) => ({ url: 'https://visa.example/a2a/' + b.toLowerCase().replace('+', '-'), protocolBinding: b, protocolVersion: '1.0' })),
});

export default {
  title: 'Agent to agent: A2A and AG-UI',
  track: 'Other protocols',
  acts: [
    {
      type: 'choice', title: 'Tool or task?', section: '14.1', concepts: ['a2a', 'primitives'],
      story: 'Your travel assistant must get a Schengen visa arranged by a partner company. The partner\'s process takes days, asks the traveller questions, and needs them to sign in to a government site.',
      prompt: 'How should the assistant reach the partner?',
      options: [
        { text: 'Delegate a task over A2A to the partner\'s agent', right: true, why: 'A goal handed to an agent that plans the steps, with input and authorization states built in.' },
        { text: 'Call a get_visa MCP tool and wait for the result', why: 'A tool call that blocks for days, with no way to ask the traveller in between.' },
        { text: 'Expose the partner\'s twelve internal steps as MCP tools', why: 'Your assistant would have to sequence a process only the partner knows.' },
        { text: 'Send the traveller an email with the partner\'s form', why: 'Works, but it is not an integration.' },
      ],
    },
    {
      type: 'code', title: 'Pick the interface from an Agent Card', section: '14.2', concepts: ['a2a'], from: SPEC,
      task: 'Write pickInterface. It receives { card, supports }: an Agent Card and the list of protocol bindings your client implements. The first entry of card.supportedInterfaces is the agent\'s preferred one. Return the url of the first entry whose protocolBinding your client supports, or null if none.',
      name: 'pickInterface',
      start: `function pickInterface({ card, supports }) {
  return card.supportedInterfaces[0].url;
}
`,
      solution: `function pickInterface({ card, supports }) {
  const hit = card.supportedInterfaces.find((i) => supports.includes(i.protocolBinding));
  return hit ? hit.url : null;
}
`,
      tests: [
        { label: 'Preferred binding supported', input: { card: card('JSONRPC', 'GRPC'), supports: ['JSONRPC', 'HTTP+JSON'] }, want: 'https://visa.example/a2a/jsonrpc' },
        { label: 'Preferred binding not supported', input: { card: card('GRPC', 'JSONRPC', 'HTTP+JSON'), supports: ['HTTP+JSON', 'JSONRPC'] }, want: 'https://visa.example/a2a/jsonrpc' },
        { label: 'Nothing in common', input: { card: card('GRPC'), supports: ['JSONRPC'] }, want: null },
      ],
    },
    {
      type: 'assign', title: 'Where is the task?', section: '14.3', concepts: ['a2a', 'tasks'], from: SPEC,
      prompt: 'Sort the A2A task states.',
      cats: ['In progress', 'Waiting for the client', 'Finished: no further change'],
      items: [
        { text: 'TASK_STATE_SUBMITTED', cat: 'In progress', why: 'Accepted, not started.' },
        { text: 'TASK_STATE_WORKING', cat: 'In progress', why: 'The agent is on it.' },
        { text: 'TASK_STATE_INPUT_REQUIRED', cat: 'Waiting for the client', why: 'The agent asked a question.' },
        { text: 'TASK_STATE_AUTH_REQUIRED', cat: 'Waiting for the client', why: 'The client must obtain more authorization.' },
        { text: 'TASK_STATE_COMPLETED', cat: 'Finished: no further change', why: 'Results are in the artifacts.' },
        { text: 'TASK_STATE_REJECTED', cat: 'Finished: no further change', why: 'The agent declined the task.' },
        { text: 'TASK_STATE_CANCELED', cat: 'Finished: no further change', why: 'Stopped on request.' },
      ],
    },
    {
      type: 'choice', title: 'Webhooks arrive twice', section: '14.3', concepts: ['a2a', 'reliable'], from: SPEC,
      story: 'Your client registered a push notification webhook for a long A2A task. Your logs show the same TASK_STATE_COMPLETED update delivered twice, and the booking confirmation email went out twice.',
      prompt: 'Whose bug is it, and what is the fix?',
      options: [
        { text: 'Yours: push delivery is at least once, so the receiver must deduplicate, for example by task id and state', right: true, why: 'Duplicates are allowed by design; the handler must be idempotent.' },
        { text: 'The agent\'s: it must deliver exactly once', why: 'The specification promises at least once.' },
        { text: 'Switch to polling with GetTask and keep the email in the poll loop', why: 'A poll loop that sends on every completed read has the same problem.' },
        { text: 'Lower the webhook timeout', why: 'Duplicates come from retries; a shorter timeout causes more of them.' },
      ],
    },
    {
      type: 'choice', title: 'AUTH_REQUIRED mid-task', section: '14.4', concepts: ['a2a', 'auth'], from: SPEC,
      story: 'Halfway through, the visa task moves to TASK_STATE_AUTH_REQUIRED: the partner agent needs the traveller to authorise access to their passport record.',
      prompt: 'What should your client do?',
      options: [
        { text: 'Have the traveller obtain the authorization out of band, then continue the task; keep authenticating every request as the Agent Card says', right: true, why: 'Credentials are obtained outside A2A and the state itself is never proof of authorization.' },
        { text: 'Forward your own access token to the partner agent', why: 'Passing your token on to another party is the same mistake as MCP token passthrough.' },
        { text: 'Treat the state as authorization granted and resend', why: 'The specification says the state alone must not be treated as authorization.' },
        { text: 'Cancel: A2A tasks cannot pause for auth', why: 'That is exactly what the state is for.' },
      ],
    },
    {
      type: 'assign', title: 'One system, four edges', section: '14.6', concepts: ['stack', 'a2a', 'acp'],
      prompt: 'A bank\'s mortgage assistant. Which protocol carries each edge?',
      cats: ['MCP', 'A2A', 'ACP', 'AG-UI'],
      items: [
        { text: 'The web page streaming the assistant\'s reply and a progress bar', cat: 'AG-UI', why: 'Agent to user interface, as a stream of events.' },
        { text: 'The assistant reading rates from the pricing system', cat: 'MCP', why: 'Agent to tool.' },
        { text: 'The assistant asking a credit bureau\'s agent to produce a risk report', cat: 'A2A', why: 'A task delegated to another company\'s agent.' },
        { text: 'A developer\'s editor running a coding agent on the assistant\'s code', cat: 'ACP', why: 'Editor to coding agent.' },
        { text: 'The assistant fetching the customer\'s uploaded payslip', cat: 'MCP', why: 'A resource or tool on a document server.' },
      ],
    },
  ],
};
