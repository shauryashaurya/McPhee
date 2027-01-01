// Lesson 7: streams, progress and subscriptions
import { tool } from '../logic/wire.js';
import { JOBS } from './servers.js';

const index = (meta) => tool('index_files', {}, meta ? { meta } : {});
const JOBS_START = JOBS
  .replace('const token = ctx.mcpReq._meta?.progressToken;', "const token = ctx.mcpReq._meta?.progressToken ?? 'job';")
  .replace('for (const done of [1, 2, 3]) {', '// Reports how many files are left')
  .replace("        if (token !== undefined) await ctx.mcpReq.notify({ method: 'notifications/progress',\n          params: { progressToken: token, progress: done, total: 3 } });",
    "      for (const left of [3, 2, 1]) {\n        await ctx.mcpReq.notify({ method: 'notifications/progress',\n          params: { progressToken: token, progress: left, total: 3 } });");

export default {
  title: 'Streams: progress and subscriptions',
  acts: [
    {
      type: 'lab', title: 'Ask for progress', section: '7.1', concepts: ['progress'],
      server: JOBS,
      intro: 'index_files reports progress, but only to a client that asks for it. When it does, the HTTP reply becomes an event stream: each event is listed in the reply.',
      presets: [
        { label: 'index_files', c: index(), py: { id: 'progress', run: '1' } },
      ],
      goals: [
        { text: 'Get the result with no progress notifications.', expect: { outcome: 'A result', progress: 0 }, solve: index() },
        { text: 'Get three progress notifications before the result.', hint: 'Add "progressToken": "p1" to params._meta.', expect: { outcome: 'A result', progress: 3 }, solve: index({ progressToken: 'p1' }) },
        { text: 'Get progress with a numeric token.', hint: 'A token may be a string or an integer.', expect: { progress: 3, contains: '"progressToken":7' }, solve: index({ progressToken: 7 }) },
      ],
    },
    {
      type: 'fix', title: 'Progress nobody asked for', section: '7.1', concepts: ['progress'],
      task: 'This tool sends progress even when the request has no progressToken, and it counts files left, so the value goes down. Send progress only when the client asked, with a value that increases each time.',
      langs: { ts: { start: JOBS_START, solution: JOBS } },
      note: 'TypeScript only: in the Python SDK, ctx.report_progress sends nothing without a token (recorded), and the in-browser Python runner does not return streamed events.',
      checks: [
        { label: 'With a token: three notifications, increasing', call: index({ progressToken: 'p1' }), expect: { outcome: 'A result', progress: 3 } },
        { label: 'Without a token: none', call: tool('index_files', {}, { id: 2 }), expect: { outcome: 'A result', progress: 0 } },
      ],
    },
    {
      type: 'predict', title: 'Listening for the wrong thing', section: '7.2', concepts: ['subs'],
      ref: { id: 'subs', run: '1' },
      prompt: 'A client opens subscriptions/listen for prompt list changes only. Another call then changes the tool list. What does the listening client receive?',
      options: [
        { text: 'No change notification', right: true, why: 'A server MUST NOT send types the client did not ask for.' },
        { text: 'notifications/tools/list_changed', why: 'Only if it had opted into toolsListChanged.' },
        { text: 'notifications/prompts/list_changed, because something changed', why: 'The prompts did not change.' },
      ],
      reason: {
        prompt: 'When a client does get notifications/tools/list_changed, what does it do?',
        options: [
          { text: 'Call tools/list again: the notification carries no data, it only makes the cached list stale', right: true, why: 'This is how notifications and ttlMs work together.' },
          { text: 'Read the new tools from the notification', why: 'The recorded notification holds only the subscriptionId.' },
          { text: 'Reopen the subscription', why: 'The stream stays open; there is nothing to reopen.' },
        ],
      },
    },
    {
      type: 'assign', title: 'Which stream carries it?', section: '7.2', concepts: ['subs', 'progress'],
      prompt: 'This revision allows two places for server-to-client notifications. Where does each travel?',
      cats: ['The response stream of its own request', 'A subscriptions/listen stream'],
      items: [
        { text: 'notifications/progress for a long tools/call', cat: 'The response stream of its own request', why: 'Progress is request-scoped.' },
        { text: 'notifications/tools/list_changed', cat: 'A subscriptions/listen stream', why: 'A change matters to every listener, not just the caller.' },
        { text: 'notifications/message, a log line about one call', cat: 'The response stream of its own request', why: 'Logs are requested per call with logLevel in _meta.' },
        { text: 'notifications/resources/updated for file:///config.json', cat: 'A subscriptions/listen stream', why: 'Opted into with resourceSubscriptions.' },
        { text: 'notifications/subscriptions/acknowledged', cat: 'A subscriptions/listen stream', why: 'It is the first message on the subscription stream.' },
      ],
    },
    {
      type: 'choice', title: 'Two subscriptions on stdio', section: '7.2', concepts: ['subs', 'transport'],
      story: 'Over stdio, a client has two subscriptions/listen requests open, with ids 4 and 9. A notifications/resources/updated arrives on stdout.',
      prompt: 'How does the client know which subscription it belongs to?',
      options: [
        { text: 'From io.modelcontextprotocol/subscriptionId in its _meta, which is 4 or 9', right: true, why: 'On stdio every subscription shares one channel, so clients MUST correlate by this field.' },
        { text: 'From the notification\'s id', why: 'Notifications have no id.' },
        { text: 'From the order: the first open subscription gets it', why: 'Nothing guarantees that.' },
        { text: 'It cannot; use one process per subscription', why: 'The subscriptionId exists exactly for this.' },
      ],
    },
  ],
};
