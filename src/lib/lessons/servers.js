// TypeScript servers the lessons run live. Most are the recorded workstation code as it is;
// the adapted ones move state that the recording passed in to module level, so a lab keeps it
import ts from '../../../data/stations-ts.json';
import agentsTs from '../../../data/agents-ts.json';

export const SHOP = ts.roles.code;
export const LOAN = ts.schema.code;
export const BANK = ts.errors.code;
export const JOBS = ts.progress.code;
export const VAULT = ts.auth.code;
export const DOCS = agentsTs.catalog.code;

const HEAD = "import { McpServer } from '@modelcontextprotocol/server';\nimport * as z from 'zod/v4';\n";

// Adapted from the mrtr workstation: the file set lives in the module
export const FILES = `import { McpServer, inputRequired, acceptedContent } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

const files = new Set(['a.txt', 'b.txt']);

export function createServer() {
  const server = new McpServer({ name: 'files', version: '1.0.0' });
  server.registerTool('erase',
    { description: 'Delete a file', inputSchema: z.object({ name: z.string() }) },
    async ({ name }, ctx) => {
      const answer = acceptedContent(ctx.mcpReq.inputResponses, 'ask');
      if (!answer) return inputRequired({ inputRequests: {
        ask: inputRequired.elicit({ message: \`Delete \${name}?\`,
          requestedSchema: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } } }) } });
      if (!answer.ok) return ({ content: [{ type: 'text', text: 'kept' }] });
      files.delete(name);
      return ({ content: [{ type: 'text', text: 'deleted ' + name + '; left: ' + [...files].join(', ') }] });
    });
  return server;
}
`;

// Adapted from the handles workstation: the basket store lives in the module
export const BASKET = HEAD + `
const baskets = new Map();

export function createServer() {
  const server = new McpServer({ name: 'basket', version: '1.0.0' });
  server.registerTool('create_basket', { description: 'Start a basket', inputSchema: z.object({}) },
    async () => {
      const id = crypto.randomUUID().slice(0, 8);
      baskets.set(id, []);
      return ({ content: [{ type: 'text', text: id }] });
    });
  server.registerTool('add_item',
    { description: 'Add to a basket', inputSchema: z.object({ basket_id: z.string(), item: z.string() }) },
    async ({ basket_id, item }) => {
      if (!baskets.has(basket_id)) return { isError: true,
        content: [{ type: 'text', text: 'Unknown basket_id. Call create_basket first.' }] };
      baskets.get(basket_id).push(item);
      return ({ content: [{ type: 'text', text: JSON.stringify(baskets.get(basket_id)) }] });
    });
  return server;
}
`;

// Adapted from the cache workstation: the hint is written into the server
export const PRICES = HEAD + `
export function createServer() {
  const server = new McpServer({ name: 'prices', version: '1.0.0' },
    { cacheHints: { 'resources/read': { ttlMs: 60000, cacheScope: 'public' } } });
  server.registerResource('price_list', 'price://list', { description: 'Price list' },
    async (uri) => ({ contents: [{ uri: uri.href, text: 'apple 1, pear 2' }] }));
  return server;
}
`;
