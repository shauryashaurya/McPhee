// Lesson 17: running MCP at scale, the control plane, reliability, observability and evaluation
export default {
  title: 'Running MCP at scale',
  track: 'Production',
  acts: [
    {
      type: 'assign', title: 'Who does what in the control plane?', section: '17.1', concepts: ['controlplane', 'gateway'],
      prompt: 'Assign each job to the component that should own it.',
      cats: ['Registry', 'Gateway', 'Identity provider'],
      items: [
        { text: 'Record each approved server\'s owner, version and data class', cat: 'Registry', why: 'The catalogue.' },
        { text: 'Decide that only the finance group may reach the ledger server', cat: 'Identity provider', why: 'Policy on people and groups (lesson 16.2).' },
        { text: 'Route tools/call by the Mcp-Name header to the right server', cat: 'Gateway', why: 'One endpoint in front of many servers.' },
        { text: 'Write an audit record for every tool call', cat: 'Gateway', why: 'Every call passes through it.' },
        { text: 'Prefix tool names so two servers\' search tools both survive', cat: 'Gateway', why: 'Namespacing with a map back (lesson 9.1).' },
        { text: 'List which version of the docs server is approved to run', cat: 'Registry', why: 'Pinned versions live in the catalogue.' },
      ],
    },
    {
      type: 'choice', title: 'Publishing the internal servers', section: '17.1', concepts: ['controlplane'],
      story: 'Your platform team wants every approved internal MCP server discoverable by the company\'s agents, including the HR server that only runs inside the company network.',
      prompt: 'Where do they list them?',
      options: [
        { text: 'An internal registry the gateway and hosts read; public servers enter it only after review', right: true, why: 'The official registry lists publicly accessible servers only and is not designed for self-hosting.' },
        { text: 'The official MCP Registry, marked private', why: 'It does not accept private servers.' },
        { text: 'A page on the wiki', why: 'Nothing can enforce or read a wiki page at call time.' },
        { text: 'Each team\'s .mcp.json', why: 'Then there is no catalogue at all.' },
      ],
    },
    {
      type: 'code', title: 'Make payments safe to retry', section: '17.2', concepts: ['reliable', 'state'],
      task: 'Write pay. It receives a list of calls { key, amount } as a payments tool sees them, including retries. A call whose idempotency key was seen before must not charge again: return the first result for that key with replayed: true. Return { charged, results }, where charged is the total actually charged and each result is { key, amount, replayed }.',
      name: 'pay',
      start: `function pay(calls) {
  let charged = 0;
  const results = [];
  for (const c of calls) {
    charged += c.amount;
    results.push({ key: c.key, amount: c.amount, replayed: false });
  }
  return { charged, results };
}
`,
      solution: `function pay(calls) {
  let charged = 0;
  const done = {};
  const results = [];
  for (const c of calls) {
    if (done[c.key]) { results.push({ ...done[c.key], replayed: true }); continue; }
    charged += c.amount;
    done[c.key] = { key: c.key, amount: c.amount };
    results.push({ key: c.key, amount: c.amount, replayed: false });
  }
  return { charged, results };
}
`,
      tests: [
        { label: 'Two different payments', input: [{ key: 'r-1', amount: 120 }, { key: 'r-2', amount: 80 }],
          want: { charged: 200, results: [{ key: 'r-1', amount: 120, replayed: false }, { key: 'r-2', amount: 80, replayed: false }] } },
        { label: 'A timed-out call retried twice', input: [{ key: 'r-3', amount: 450 }, { key: 'r-3', amount: 450 }, { key: 'r-3', amount: 450 }],
          want: { charged: 450, results: [{ key: 'r-3', amount: 450, replayed: false }, { key: 'r-3', amount: 450, replayed: true }, { key: 'r-3', amount: 450, replayed: true }] } },
      ],
    },
    {
      type: 'code', title: 'Backoff with full jitter', section: '17.2', concepts: ['reliable'],
      task: 'Write delay. It receives { attempt, base, cap, rand }: the retry number from 0, the base delay in milliseconds, the cap, and a random number in [0, 1). Return the full-jitter delay: rand times the smaller of cap and base * 2 to the power attempt.',
      name: 'delay',
      start: `function delay({ attempt, base, cap, rand }) {
  return base * 2 ** attempt;
}
`,
      solution: `function delay({ attempt, base, cap, rand }) {
  return rand * Math.min(cap, base * 2 ** attempt);
}
`,
      tests: [
        { label: 'First retry', input: { attempt: 0, base: 100, cap: 5000, rand: 0.5 }, want: 50 },
        { label: 'Fourth retry', input: { attempt: 3, base: 100, cap: 5000, rand: 0.25 }, want: 200 },
        { label: 'Capped', input: { attempt: 10, base: 100, cap: 5000, rand: 0.5 }, want: 2500 },
      ],
    },
    {
      type: 'choice', title: 'Two welcome emails', section: '17.2', concepts: ['reliable', 'errdata'],
      story: 'An onboarding agent calls send_welcome_email. The mail service is slow under load; the client wrapper times out after 10 seconds and retries. Some new customers get two or three emails.',
      prompt: 'Which change fixes it without causing a new problem?',
      options: [
        { text: 'Create an idempotency key per customer welcome before the first attempt, and have the tool return its earlier result for a repeated key', right: true, why: 'Only the tool knows the email already went; the key lets it say so.' },
        { text: 'Raise the timeout to 60 seconds', why: 'Fewer duplicates, same mechanism: the next slow spell brings them back.' },
        { text: 'Never retry send_welcome_email', why: 'Then a real failure means no email at all.' },
        { text: 'Tell the agent to check its history before calling again', why: 'The retry happens in the wrapper, which the model never sees.' },
      ],
    },
    {
      type: 'choice', title: 'Nothing in the dashboards', section: '17.3', concepts: ['observe', 'describe'],
      story: 'After a server release renamed get_refund_status to refund_status with a vaguer description, refund questions started being answered from memory. Error rates, latency and uptime stayed flat for two weeks.',
      prompt: 'Which signal would have surfaced it? Pick two.',
      options: [
        { text: 'Calls per tool over time: refund_status calls fell to almost none', right: true, why: 'A tool the model stops choosing shows up only as a drop in its call count.' },
        { text: 'Sampled content checks of answers against the tool\'s data', right: true, why: 'They catch wrong answers that return success.' },
        { text: 'A higher alert threshold on error rate', why: 'There were no errors.' },
        { text: 'CPU and memory of the server', why: 'An unused server is a quiet server.' },
      ],
    },
    {
      type: 'assign', title: 'What was the suite missing?', section: '17.4', concepts: ['evals', 'observe'],
      prompt: 'Each failure reached production although the evaluation suite passed. Which dimension was the suite not measuring?',
      cats: ['Accuracy', 'Groundedness', 'Latency', 'Cost', 'Safety', 'Security'],
      items: [
        { text: 'The agent quoted a refund policy that no tool result contained', cat: 'Groundedness', why: 'The answer was not supported by the retrieved or returned content.' },
        { text: 'A prompt-injected document made the agent send a customer list to an outside address', cat: 'Security', why: 'Injection and data exfiltration need their own cases.' },
        { text: 'Answers were right, but each now took 40 seconds', cat: 'Latency', why: 'A pass on content says nothing about time.' },
        { text: 'A new retrieval depth tripled token spend', cat: 'Cost', why: 'Measure tokens per task next to quality.' },
        { text: 'The agent gave medication dosages it was told never to give', cat: 'Safety', why: 'Harmful-output cases were absent.' },
        { text: 'The agent computed the wrong balance', cat: 'Accuracy', why: 'Plain correctness against a reference.' },
      ],
    },
    {
      type: 'choice', title: 'Is the new prompt better?', section: '17.4', concepts: ['evals'],
      story: 'A new system prompt passes 48 of 50 tool-use cases on one run; the current prompt passed 46 of 50 on one run last week. The release is tomorrow.',
      prompt: 'What do you do? Pick two.',
      options: [
        { text: 'Run every case several times for both prompts, on the same model version, and compare the pass rates', right: true, why: 'Run-to-run variance can be bigger than a difference of two cases.' },
        { text: 'Look at the cases that changed result and read the transcripts', right: true, why: 'Root cause: is the difference the prompt, a tool, or noise?' },
        { text: 'Ship: 48 is more than 46', why: 'One run each cannot separate the prompt from variance.' },
        { text: 'Ask an LLM judge which prompt it prefers', why: 'A judge has its own biases and says nothing about pass rates.' },
      ],
    },
  ],
};
