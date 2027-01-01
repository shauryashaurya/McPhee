// Lesson 11: mastery check, scenarios across every lesson and the capstone build
export default {
  title: 'Mastery check',
  noFlows: true,
  acts: [
    {
      type: 'choice', title: 'An agent that retries everything', section: 'part-1-scenarios', concepts: ['errdata', 'errors'],
      story: 'A support agent calls lookup_order and gets isError: true with the text "Operation failed" for a database timeout, a malformed id and a permission problem. The agent retries all three.',
      prompt: 'What is the best fix?',
      options: [
        { text: 'Return isError with a category and whether a retry can work in structuredContent, and a message written for the agent', right: true, why: 'Then the agent can tell "retry" from "fix the input" from "hand over" (lesson 4).' },
        { text: 'Return a JSON-RPC error instead of isError', why: 'A protocol error is less actionable for the model, not more.' },
        { text: 'Tell the agent in the system prompt never to retry', why: 'Then the timeout, which a retry would fix, is never retried.' },
        { text: 'Retry inside the server until the call succeeds', why: 'A malformed id never succeeds; the call hangs.' },
      ],
    },
    {
      type: 'choice', title: 'Forty tools, wrong pick', section: 'part-1-scenarios', concepts: ['describe', 'scope', 'choice'],
      story: 'An agent with 40 tools from six servers often calls search_tickets when it should call search_docs.',
      prompt: 'Which changes help most? Pick two.',
      options: [
        { text: 'Give each subagent only the tools its role needs', right: true, why: 'Fewer, distinct tools are chosen more reliably (lesson 9).' },
        { text: 'Rewrite both descriptions: what each searches, the input, and what it is not for', right: true, why: 'The description is what the model chooses by (lesson 4).' },
        { text: 'Force tool_choice {"type": "any"} on Claude Opus 5.6', why: 'Rejected with HTTP 400 on that model, and it would not pick the right tool anyway.' },
        { text: 'Raise the model\'s temperature', why: 'More randomness does not improve choices.' },
      ],
    },
    {
      type: 'choice', title: 'A gateway cache', section: 'part-1-scenarios', concepts: ['cache', 'gateway'],
      story: 'A gateway caches tools/list results. The server filters the list by the caller\'s role and returns cacheScope "public".',
      prompt: 'What can go wrong?',
      options: [
        { text: 'The gateway may serve one user\'s filtered list to another user', right: true, why: 'A list that depends on the caller must be "private" (lesson 5).' },
        { text: 'Nothing: ttlMs bounds how stale the list can get', why: 'Staleness is not the problem; whose list it is, is.' },
        { text: 'The gateway refuses to cache a filtered list', why: 'It cannot know the list is filtered; cacheScope is how it is told.' },
      ],
    },
    {
      type: 'choice', title: 'Behind a load balancer', section: 'part-1-scenarios', concepts: ['state', 'mrtr'],
      story: 'A server behind a load balancer returns input_required for a confirmation. Retries that reach another instance fail with "Invalid or expired requestState".',
      prompt: 'What is the fix?',
      options: [
        { text: 'Give every instance the same RequestStateSecurity keys, and keep the expiry and binding checks', right: true, why: 'Any instance can then check state another one sealed (lesson 6).' },
        { text: 'Turn off the integrity check', why: 'Then any client can edit the state it sends back.' },
        { text: 'Use sticky sessions so retries reach the same instance', why: 'It works until an instance restarts; the protocol is stateless so you need not rely on it.' },
        { text: 'Return the state in plain JSON', why: 'Readable and editable by the client.' },
      ],
    },
    {
      type: 'choice', title: 'Never drop a table unasked', section: 'part-1-scenarios', concepts: ['hooks', 'trust'],
      story: 'You must guarantee that the model never runs drop_table without a person\'s approval.',
      prompt: 'Where do you enforce it?',
      options: [
        { text: 'A PreToolUse hook or host permission rule that asks or denies, plus authorization on the server', right: true, why: 'Code is deterministic; the model is not (lessons 8 and 9).' },
        { text: 'destructiveHint: true on the tool', why: 'An annotation describes; it enforces nothing.' },
        { text: 'The description says "Ask the user first"', why: 'The model may not follow it.' },
        { text: 'The system prompt', why: 'Followed most of the time, not always.' },
      ],
    },
    {
      type: 'choice', title: 'A catalogue behind search', section: 'part-1-scenarios', concepts: ['catalog'],
      story: 'A product catalogue of 300 items, each with a slug and a one-line summary, is exposed only as search_products(query). Agents often report "no such product" when one exists under another name.',
      prompt: 'What do you change?',
      options: [
        { text: 'Add the catalogue as a resource the host can attach, keep search for the long tail, and say in its description what it matches', right: true, why: 'A short list the model can read beats guessing search terms (lesson 5).' },
        { text: 'Tell the agent to search ten times with different words', why: 'Slower and still a guess.' },
        { text: 'Return all 300 items from every search', why: 'The description and the result no longer match, and every call costs context.' },
      ],
    },
    {
      type: 'choice', title: 'Two versions in one request', section: 'part-1-scenarios', concepts: ['meta', 'transport'],
      story: 'A client sends MCP-Protocol-Version: 2026-07-28 in the header and 2025-11-25 in _meta.',
      prompt: 'What does the server answer? (Recorded.)',
      options: [
        { text: 'HTTP 400 with -32020 HeaderMismatch', right: true, why: 'The header and the body must agree (lesson 2).' },
        { text: 'It serves the request with the _meta version', why: 'The server must not pick one.' },
        { text: 'HTTP 400 with -32022 UnsupportedProtocolVersion', why: 'Both versions are supported; they disagree.' },
      ],
    },
    {
      type: 'choice', title: 'A key in .mcp.json', section: 'part-1-scenarios', concepts: ['config'],
      story: 'A teammate commits .mcp.json with "Authorization": "Bearer sk-live-...".',
      prompt: 'What do you do? Pick two.',
      options: [
        { text: 'Rotate the token at once', right: true, why: 'It is in the history even after you edit the file.' },
        { text: 'Replace the value with ${VAR}, so each person\'s environment supplies it', right: true, why: 'The project file stays shareable (lesson 9).' },
        { text: 'Delete the line in a new commit and carry on', why: 'The old commit still holds the key.' },
        { text: 'Move the file to .gitignore', why: 'The team loses the shared config and the key is still leaked.' },
      ],
    },
    {
      type: 'choice', title: 'The stream drops at 40 seconds', section: 'part-1-scenarios', concepts: ['progress', 'tasks', 'transport'],
      story: 'A tools/call streaming progress over HTTP loses its connection after 40 seconds.',
      prompt: 'How does the client get the result?',
      options: [
        { text: 'It sends the request again with a new id, so the tool must be safe to repeat; long work should be a task', right: true, why: 'Stream resumption was removed (lessons 3 and 10).' },
        { text: 'It reconnects with Last-Event-ID', why: 'Resumption was removed in this revision.' },
        { text: 'It waits on subscriptions/listen for the result', why: 'That stream carries change notifications, not results.' },
      ],
    },
    { type: 'build', title: 'Build the trading desk server', section: 'part-2-capstone-a-trading-desk-server', concepts: ['primitives', 'errors', 'schema', 'mrtr'] },
  ],
};
