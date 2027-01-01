// Lesson 6: state without sessions
import { tool } from '../logic/wire.js';
import { FILES } from './servers.js';

const FORMS = { elicitation: { form: {} } };
const erase = (id, extra = {}, caps = FORMS) => {
  const c = tool('erase', { name: 'a.txt' }, { id, caps });
  c.body.params = { ...c.body.params, ...extra };
  return c;
};

const BASKET_PY = (check) => `import uuid
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer("basket")
baskets = {}  # in production: a store every instance shares

@mcp.tool(description="Start a basket. Returns its basket_id.")
def create_basket() -> str:
    basket_id = uuid.uuid4().hex
    baskets[basket_id] = []
    return basket_id

@mcp.tool(description="Add an item to a basket made by create_basket")
def add_item(basket_id: str, item: str) -> list[str]:
${check}
    baskets[basket_id].append(item)
    return baskets[basket_id]
`;
const PY_START = '    # Be forgiving: make the basket if it does not exist yet\n    baskets.setdefault(basket_id, [])';
const PY_FIX = '    if basket_id not in baskets:\n        raise ToolError("Unknown basket_id. Call create_basket first.")';

const BASKET_TS = (check) => `import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

const baskets = new Map(); // in production: a store every instance shares

export function createServer() {
  const server = new McpServer({ name: 'basket', version: '1.0.0' });
  server.registerTool('create_basket', { description: 'Start a basket. Returns its basket_id.', inputSchema: z.object({}) },
    async () => {
      const id = crypto.randomUUID();
      baskets.set(id, []);
      return ({ content: [{ type: 'text', text: id }] });
    });
  server.registerTool('add_item',
    { description: 'Add an item to a basket made by create_basket', inputSchema: z.object({ basket_id: z.string(), item: z.string() }) },
    async ({ basket_id, item }) => {
${check}
      baskets.get(basket_id).push(item);
      return ({ content: [{ type: 'text', text: JSON.stringify(baskets.get(basket_id)) }] });
    });
  return server;
}
`;
const TS_START = '      // Be forgiving: make the basket if it does not exist yet\n      if (!baskets.has(basket_id)) baskets.set(basket_id, []);';
const TS_FIX = "      if (!baskets.has(basket_id)) return { isError: true,\n        content: [{ type: 'text', text: 'Unknown basket_id. Call create_basket first.' }] };";

export default {
  title: 'State without sessions',
  acts: [
    {
      type: 'order', title: 'Put a confirmation in order', section: '6.2', concepts: ['mrtr'],
      prompt: 'A tool deletes a file only after the person confirms. Put the steps of the exchange in order.',
      items: [
        { text: 'Client sends tools/call erase a.txt with id 1, declaring it can show forms' },
        { text: 'Server answers resultType "input_required" with an elicitation and a requestState; request 1 is now over' },
        { text: 'Client shows the person "Delete a.txt?"' },
        { text: 'The person ticks ok and accepts' },
        { text: 'Client sends tools/call erase a.txt again, with a new id, the answer in inputResponses and the same requestState' },
        { text: 'Server checks the state and the answer, deletes the file and returns a complete result' },
      ],
    },
    {
      type: 'lab', title: 'Confirm a deletion by hand', section: '6.2', concepts: ['mrtr'],
      server: FILES,
      intro: 'You are the client. The server holds a.txt and b.txt and asks before deleting. Send the first call, read the input request, then write the retry yourself. This TypeScript server asks under the key "ask"; the Python one used "builtins:ask".',
      presets: [
        { label: 'First call', c: erase(1), py: { id: 'mrtr', run: '0' } },
        { label: 'Retry that accepts', c: erase(2, { inputResponses: { ask: { action: 'accept', content: { ok: true } } } }) },
        { label: 'A client that cannot show forms', c: erase(1, {}, {}), py: { id: 'mrtr', run: '4' } },
      ],
      goals: [
        { text: 'Get an input_required result.', expect: { outcome: 'input_required' }, solve: erase(1) },
        { text: 'Keep the file: answer with ok set to false.', expect: { outcome: 'A result', contains: 'kept' }, solve: erase(2, { inputResponses: { ask: { action: 'accept', content: { ok: false } } } }) },
        { text: 'Answer under the wrong key and see what the server does.', after: 'It asked again. A server that is missing what it needs SHOULD return a new input_required rather than an error.', expect: { outcome: 'input_required' }, solve: erase(3, { inputResponses: { confirm: { action: 'accept', content: { ok: true } } } }) },
        { text: 'Get -32021 from a client that declares no form support.', expect: { code: -32021 }, solve: erase(1, {}, {}) },
        { text: 'Delete the file.', expect: { outcome: 'A result', contains: 'deleted a.txt' }, solve: erase(4, { inputResponses: { ask: { action: 'accept', content: { ok: true } } } }) },
      ],
    },
    {
      type: 'predict', title: 'The same retry, twice', section: '6.3', concepts: ['state'],
      ref: { id: 'state', run: '1' },
      prompt: 'The Python server seals requestState with a key and checks it. A client sends the same valid retry twice. Is the second one accepted?',
      options: [
        { text: 'Yes, both are accepted', right: true, why: 'Recorded: accepted both times.' },
        { text: 'No, the second is rejected as a replay', why: 'Integrity and expiry checks do not make state single use.' },
        { text: 'No, the server remembers the first requestState in its session', why: 'There is no session.' },
      ],
      reason: {
        prompt: 'For a payment confirmed this way, what must the server add?',
        options: [
          { text: 'Record server-side that this state was used, and refuse it the second time', right: true, why: 'The spec says servers that need at-most-once MUST enforce it themselves.' },
          { text: 'A shorter expiry is enough', why: 'An immediate replay is still inside any expiry.' },
          { text: 'Encrypt the state instead of signing it', why: 'Either way, the same valid state can be sent twice.' },
        ],
      },
    },
    {
      type: 'fix', title: 'Refuse invented handles', section: '6.1', concepts: ['handles'],
      task: 'add_item quietly creates a basket for any basket_id it is given, so a model that invents an id never finds out, and the items go nowhere anyone will look. Return a tool error that tells the model what to do instead.',
      langs: { py: { start: BASKET_PY(PY_START), solution: BASKET_PY(PY_FIX) }, ts: { start: BASKET_TS(TS_START), solution: BASKET_TS(TS_FIX) } },
      checks: [
        { label: 'create_basket returns an id', call: tool('create_basket'), expect: { outcome: 'A result' } },
        { label: 'add_item with an invented id is refused, and says to call create_basket', call: tool('add_item', { basket_id: 'b-42', item: 'pear' }, { id: 2 }), expect: { outcome: 'A result with isError', contains: 'create_basket' } },
      ],
    },
    {
      type: 'debug', title: 'Fine on a laptop, broken in production', section: '6.1', concepts: ['handles'],
      story: 'The basket server passes every test on a laptop. Behind the production load balancer, customers lose their baskets. This exchange was recorded with two server instances.',
      ref: { id: 'handles', run: '2' },
      prompt: 'Click the first line that shows something went wrong.',
      mark: '"isError": true',
      markWhy: 'The second call failed, although it used the id the first call had just returned.',
      diagnose: {
        prompt: 'Why did a real handle fail?',
        options: [
          { text: 'The second call reached another instance, whose memory has no such basket; keep handle state in a store every instance shares', right: true, why: 'State in one process is invisible to the next.' },
          { text: 'The model changed the basket_id', why: 'Look at the request: it is the same id.' },
          { text: 'The session expired between the calls', why: 'There are no sessions in this revision.' },
          { text: 'add_item needs an Mcp-Session-Id header', why: 'Sessions and that header were removed.' },
        ],
      },
    },
    {
      type: 'choice', title: 'Transfers that happen twice', section: '6.3', concepts: ['state', 'mrtr'],
      story: 'transfer_funds asks the person to confirm with input_required, then completes on the retry. requestState is sealed, bound to the amount and recipient, and expires after five minutes. An attacker captures one valid retry.',
      prompt: 'Which attacks still work? Pick two.',
      options: [
        { text: 'Sending the captured retry again at once', right: true, why: 'It is valid, bound to the right request and inside the expiry.' },
        { text: 'Sending it again four minutes later', right: true, why: 'Still inside the expiry and still valid. Only a server-side record of use stops this.' },
        { text: 'Changing the amount in the retry', why: 'The state is bound to the amount, so the check fails.' },
        { text: 'Sending it again an hour later', why: 'The expiry stops it.' },
      ],
    },
  ],
};
