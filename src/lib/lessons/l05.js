// Lesson 5: resources, prompts and caching
import { tool, call, read } from '../logic/wire.js';
import { DOCS } from './servers.js';

const MINE_PY = (scope) => `from mcp.server import MCPServer
from mcp.server.caching import CacheHint

# One minute of caching for resources/read
mcp = MCPServer("account", cache_hints={"resources/read": CacheHint(ttl_ms=60000, scope="${scope}")})

# The orders of whoever is asking; here a fixed list stands in for a lookup by the caller's token
@mcp.resource("me://orders", description="The caller's own open orders")
def my_orders() -> str:
    return "A-1002 (80), A-1007 (215)"
`;
const MINE_TS = (scope) => `import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

export function createServer() {
  // One minute of caching for resources/read
  const server = new McpServer({ name: 'account', version: '1.0.0' },
    { cacheHints: { 'resources/read': { ttlMs: 60000, cacheScope: '${scope}' } } });
  // The orders of whoever is asking; here a fixed list stands in for a lookup by the caller's token
  server.registerResource('my_orders', 'me://orders', { description: "The caller's own open orders" },
    async (uri) => ({ contents: [{ uri: uri.href, text: 'A-1002 (80), A-1007 (215)' }] }));
  return server;
}
`;

export default {
  title: 'Resources, prompts and caching',
  acts: [
    {
      type: 'assign', title: 'Resource or tool?', section: '5.1', concepts: ['catalog', 'primitives'],
      prompt: 'The same data can be offered either way. Which fits each need best?',
      cats: ['Resource', 'Tool'],
      items: [
        { text: 'A catalogue of 300 products, each with a slug and a one-line summary', cat: 'Resource', why: 'Small and stable: the host can attach it so the model sees what exists.' },
        { text: 'Full-text search over two million support tickets', cat: 'Tool', why: 'Far too large to attach; the model asks questions nobody could predict.' },
        { text: 'The project\'s API schema, attached when a person types @api:schema', cat: 'Resource', why: 'Context the application attaches on request.' },
        { text: 'Create a shipment', cat: 'Tool', why: 'An action with side effects.' },
        { text: 'One support article by slug, docs://articles/{slug}', cat: 'Resource', why: 'A URI template gives a family of readable resources.' },
        { text: 'The live exchange rate, fetched when the model decides it needs it', cat: 'Tool', why: 'The model decides when, mid-task.' },
      ],
    },
    {
      type: 'lab', title: 'Explore a knowledge base', section: '5.1', concepts: ['catalog'],
      server: DOCS,
      intro: 'A support knowledge base with a catalogue resource, an article template and a search tool, on TypeScript.',
      presets: [
        { label: 'resources/list', c: call('resources/list'), py: { id: 'catalog', run: '0' } },
        { label: 'read docs://index', c: read('docs://index'), py: { id: 'catalog', run: '1' } },
        { label: 'search_docs', c: tool('search_docs', { query: 'refund' }), py: { id: 'catalog', run: '3' } },
      ],
      goals: [
        { text: 'Find the article template. resources/list does not show it.', hint: 'Try the method resources/templates/list.', expect: { contains: 'docs://articles/{slug}' }, solve: call('resources/templates/list') },
        { text: 'Read the shipping times article through the template.', expect: { contains: 'express next day' }, solve: read('docs://articles/shipping-times') },
        { text: 'Search for "chargeback" and get a successful, empty result.', expect: { outcome: 'A result', contains: '[]' }, solve: tool('search_docs', { query: 'chargeback' }) },
        { text: 'Read a URI that does not exist and get -32602.', expect: { code: -32602 }, solve: read('docs://guides/setup') },
        { text: 'Find the caching hints on a read result.', expect: { at: { 'result.ttlMs': 0, 'result.cacheScope': 'private' } }, solve: read('docs://index') },
      ],
    },
    {
      type: 'predict', title: 'No hint configured', section: '5.3', concepts: ['cache'],
      ref: { id: 'cache', run: '0' },
      prompt: 'The price-list server sets no caching hint. Who may reuse its resources/read result?',
      options: [
        { text: 'Nobody: it is stale at once', right: true, why: 'Recorded: ttlMs 0, cacheScope private.' },
        { text: 'Anyone, for a minute', why: 'That needs ttlMs 60000 and cacheScope public, set deliberately.' },
        { text: 'The same user, for the default five minutes', why: 'There is no five-minute default. Absent hints mean 0.' },
      ],
      reason: {
        prompt: 'Why is that a good default?',
        options: [
          { text: 'Caching nothing is slow but never shows stale or private data to the wrong person', right: true, why: 'Each hint is a promise the server must be able to keep.' },
          { text: 'Because MCP forbids caching resources', why: 'resources/read is cacheable; the server must set the hints.' },
        ],
      },
    },
    {
      type: 'fix', title: 'A per-user result marked public', section: '5.3', concepts: ['cache'],
      task: 'me://orders returns the caller\'s own orders, but the server marks it public, so a shared gateway may serve one person\'s orders to another. Make it safe to cache for the same caller only, still for 60 seconds.',
      langs: { py: { start: MINE_PY('public'), solution: MINE_PY('private') }, ts: { start: MINE_TS('public'), solution: MINE_TS('private') } },
      checks: [
        { label: 'The result may be cached for 60 seconds by the same caller only', call: read('me://orders'), expect: { outcome: 'A result', at: { 'result.cacheScope': 'private', 'result.ttlMs': 60000 } } },
      ],
    },
    {
      type: 'choice', title: 'The gateway that mixed up users', section: '5.3', concepts: ['cache', 'gateway'],
      story: 'A gateway in front of an HR server caches tools/list. The list depends on the caller\'s role: managers also get approve_salary. The server returns cacheScope "public" and ttlMs 300000.',
      prompt: 'What happens, and what is the fix?',
      options: [
        { text: 'An employee may be shown approve_salary from a manager\'s cached list. The server must return cacheScope "private" and still check the role on every call.', right: true, why: 'public promises the result is the same for everyone; a filtered list is not. cacheScope is never access control.' },
        { text: 'Nothing: the gateway caches per token anyway.', why: 'public explicitly allows sharing across callers.' },
        { text: 'Set ttlMs to 0 and keep public.', why: 'That stops reuse here, but the scope is still a false promise; the right fix is private.' },
        { text: 'Move approve_salary into a prompt.', why: 'Changing the primitive does not change who may see it.' },
      ],
    },
  ],
};
