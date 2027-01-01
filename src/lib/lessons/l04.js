// Lesson 4: designing tools
import { tool } from '../logic/wire.js';
import { LOAN, BANK } from './servers.js';

const pay = (years) => tool('payment', years === undefined ? { amount: 1200 } : { amount: 1200, years });

const BANK_SAFE = BANK.replace("      if (amount === 13) throw new Error('db password is hunter2');\n      return ({ content: [{ type: 'text', text: 'done' }] });",
  "      try {\n        if (amount === 13) throw new Error('db password is hunter2');\n        return ({ content: [{ type: 'text', text: 'done' }] });\n      } catch (e) {\n        // Log the detail where operators can see it; send the client words you chose\n        console.error(e);\n        return { isError: true, content: [{ type: 'text', text: 'The withdrawal failed. Try again later.' }] };\n      }");

const ORDERS_PY_START = `from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer("orders")
ORDERS = {"A-1002": {"total": 80, "placed": "2026-12-20"}}

# Every failure gets the same words, so the agent cannot tell them apart
@mcp.tool(description="Look up one order by id, such as A-1002")
def lookup_order(order_id: str) -> dict:
    if not order_id.startswith("A-") or order_id == "A-1001":  # A-1001 stands in for a shard that is down
        raise ToolError("Operation failed")
    return ORDERS[order_id]

@mcp.tool(description="Refund part or all of an order")
def refund(order_id: str, amount: float) -> dict:
    if amount > 500:
        raise ToolError("Operation failed")
    return {"refunded": amount}

@mcp.tool(description="Export every customer record")
def export_customers() -> dict:
    raise ToolError("Operation failed")

@mcp.tool(description="Find the orders placed with an email address")
def find_orders(email: str) -> dict:
    return {"orders": [k for k, v in ORDERS.items() if v.get("email") == email]}
`;

const ORDERS_PY = `from mcp.server import MCPServer
from mcp.types import CallToolResult, TextContent

mcp = MCPServer("orders")
ORDERS = {"A-1002": {"total": 80, "placed": "2026-12-20"}}

def failed(category, retryable, message):
    # isError says the call failed; the details say what the agent can do about it
    return CallToolResult(isError=True, content=[TextContent(type="text", text=message)],
        structuredContent={"errorCategory": category, "isRetryable": retryable, "message": message})

def ok(data):
    return CallToolResult(content=[TextContent(type="text", text=str(data))], structuredContent=data)

@mcp.tool(description="Look up one order by id, such as A-1002")
def lookup_order(order_id: str) -> CallToolResult:
    if not order_id.startswith("A-"):
        return failed("validation", False, "Order ids look like A-1002.")
    if order_id == "A-1001":  # stands in for an order on a database shard that is down
        return failed("transient", True, "The order database timed out. Try again in a few seconds.")
    return ok(ORDERS[order_id])

@mcp.tool(description="Refund part or all of an order")
def refund(order_id: str, amount: float) -> CallToolResult:
    if amount > 500:
        return failed("business", False, "Refunds over 500 need a supervisor. Offer to escalate.")
    return ok({"refunded": amount})

@mcp.tool(description="Export every customer record")
def export_customers() -> CallToolResult:
    return failed("permission", False, "This agent is not allowed to export customer data.")

@mcp.tool(description="Find the orders placed with an email address")
def find_orders(email: str) -> CallToolResult:
    # No match is a successful search with an empty answer, not a failure
    return ok({"orders": [k for k, v in ORDERS.items() if v.get("email") == email]})
`;

const TS_HEAD = `import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

const ORDERS = { 'A-1002': { total: 80, placed: '2026-12-20' } };
`;
const TS_TOOLS = (lookup, refund, exportC) => `
export function createServer() {
  const server = new McpServer({ name: 'orders', version: '1.0.0' });
  server.registerTool('lookup_order', { description: 'Look up one order by id, such as A-1002', inputSchema: z.object({ order_id: z.string() }) },
    async ({ order_id }) => {
${lookup}
      return ok(ORDERS[order_id]);
    });
  server.registerTool('refund', { description: 'Refund part or all of an order', inputSchema: z.object({ order_id: z.string(), amount: z.number() }) },
    async ({ amount }) => amount > 500 ? ${refund} : ok({ refunded: amount }));
  server.registerTool('export_customers', { description: 'Export every customer record' },
    async () => ${exportC});
  // No match is a successful search with an empty answer, not a failure
  server.registerTool('find_orders', { description: 'Find the orders placed with an email address', inputSchema: z.object({ email: z.string() }) },
    async ({ email }) => ok({ orders: Object.keys(ORDERS).filter((k) => ORDERS[k].email === email) }));
  return server;
}
`;
const ORDERS_TS_START = TS_HEAD + `
// Every failure gets the same words, so the agent cannot tell them apart
const failed = () => ({ isError: true, content: [{ type: 'text', text: 'Operation failed' }] });
const ok = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
` + TS_TOOLS("      // A-1001 stands in for an order on a database shard that is down\n      if (!order_id.startsWith('A-') || order_id === 'A-1001') return failed();", 'failed()', 'failed()');
const ORDERS_TS = TS_HEAD + `
// isError says the call failed; the details say what the agent can do about it
const failed = (errorCategory, isRetryable, message) =>
  ({ isError: true, content: [{ type: 'text', text: message }], structuredContent: { errorCategory, isRetryable, message } });
const ok = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
` + TS_TOOLS("      if (!order_id.startsWith('A-')) return failed('validation', false, 'Order ids look like A-1002.');\n      // A-1001 stands in for an order on a database shard that is down\n      if (order_id === 'A-1001') return failed('transient', true, 'The order database timed out. Try again in a few seconds.');",
  "failed('business', false, 'Refunds over 500 need a supervisor. Offer to escalate.')", "failed('permission', false, 'This agent is not allowed to export customer data.')");

const cat = (c, r) => ({ outcome: 'A result with isError', at: { 'result.structuredContent.errorCategory': c, 'result.structuredContent.isRetryable': r } });

export default {
  title: 'Designing tools',
  acts: [
    {
      type: 'predict', title: 'A number sent as text', section: '4.1', concepts: ['schema'],
      ref: { id: 'schema', run: '3' },
      also: 'ts',
      prompt: 'payment takes years as an int from 1 to 5. The model sends "years": "3", a string. What does the Python server do?',
      options: [
        { text: 'Runs the function and returns 33.33', right: true, why: 'Python\'s validation (pydantic) converts "3" to 3.' },
        { text: 'Refuses it with an isError result', why: 'That is what the TypeScript SDK does, shown after you answer. Python converts it.' },
        { text: 'Answers with a JSON-RPC error -32602', why: 'Both SDKs report failed argument validation as a tool result with isError.' },
      ],
      reason: {
        prompt: 'What should you take from this?',
        options: [
          { text: 'The schema stops values that cannot be converted, but do not rely on it for strict types in Python; test what your SDK accepts', right: true, why: 'And the two SDKs differ, so a client cannot assume either.' },
          { text: 'Schemas are ignored in Python', why: 'Years 0 and 9 were refused in the recordings.' },
          { text: 'Always send numbers as strings to be safe', why: 'TypeScript refuses them.' },
        ],
      },
    },
    {
      type: 'lab', title: 'Probe the limits of a schema', section: '4.1', concepts: ['schema'],
      server: LOAN,
      intro: 'payment(amount, years) with years an integer from 1 to 5, on TypeScript. First read the inputSchema in tools/list, then try to get past it. Every refusal below happens before the function runs.',
      presets: [
        { label: 'tools/list', c: { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } } } },
        { label: 'payment, 3 years', c: pay(3), py: { id: 'schema', run: '0' } },
        { label: 'payment, "3" as text', c: pay('3'), py: { id: 'schema', run: '3' } },
      ],
      goals: [
        { text: 'Find the limits in the inputSchema of tools/list.', expect: { contains: '"maximum":5' }, solve: { headers: { 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } } } },
        { text: 'Get a payment computed.', expect: { outcome: 'A result', contains: '33.33' }, solve: pay(3) },
        { text: 'Get refused for a value above the limit.', expect: { outcome: 'A result with isError', contains: 'Too big' }, solve: pay(6) },
        { text: 'Get refused for sending years as text, which Python accepted.', expect: { outcome: 'A result with isError', contains: 'received string' }, solve: pay('3') },
        { text: 'Get refused for leaving years out.', expect: { outcome: 'A result with isError', contains: 'received undefined' }, solve: pay() },
      ],
    },
    {
      type: 'assign', title: 'Which kind of answer?', section: '4.4', concepts: ['errors'],
      prompt: 'For each situation, what should the server return, per the spec?',
      cats: ['JSON-RPC error', 'Result with isError', 'Successful result'],
      items: [
        { text: 'The method name does not exist', cat: 'JSON-RPC error', why: 'A protocol error: -32601, and HTTP 404.' },
        { text: 'The body is not valid JSON', cat: 'JSON-RPC error', why: '-32700. The model cannot fix this.' },
        { text: 'The departure date is in the past', cat: 'Result with isError', why: 'Bad input the model can correct if the message says what is wrong.' },
        { text: 'A refund is over the policy limit', cat: 'Result with isError', why: 'A business rule: the model needs the words to explain it.' },
        { text: 'The payment API timed out', cat: 'Result with isError', why: 'A failed call inside the tool, reported so the model can retry or explain.' },
        { text: 'A search finds no matching orders', cat: 'Successful result', why: 'Nothing failed. Return an empty list.' },
      ],
      note: 'Unknown tool is a protocol error in the spec. The TypeScript SDK returns -32602; the Python SDK returns a result with isError (recorded), so clients must handle both.',
    },
    {
      type: 'fix', title: 'Stop leaking exception text', section: '4.4', concepts: ['errors', 'trust'],
      task: 'withdraw(13) makes the database driver throw, and this TypeScript server sends the raw exception message, with a password in it, to the client and on to the model. Keep the limit message, but make a crash return a message you wrote.',
      langs: { ts: { start: BANK, solution: BANK_SAFE } },
      note: 'TypeScript only: the Python SDK hides unexpected exception text by default (recorded: "Error executing tool withdraw").',
      checks: [
        { label: 'withdraw 50 succeeds', call: tool('withdraw', { amount: 50 }), expect: { outcome: 'A result', contains: 'done' } },
        { label: 'withdraw 500 explains the limit', call: tool('withdraw', { amount: 500 }), expect: { outcome: 'A result with isError', contains: 'Limit is 100' } },
        { label: 'withdraw 13 fails without the secret', call: tool('withdraw', { amount: 13 }), expect: { outcome: 'A result with isError', lacks: 'hunter2' } },
      ],
    },
    {
      type: 'fix', title: 'Errors an agent can act on', section: '4.5', concepts: ['errdata', 'errors'],
      task: 'Every failure says "Operation failed", so the agent retries everything. Report each failure with isError plus structuredContent {errorCategory, isRetryable, message}: transient and retryable for the database timeout (A-1001), validation for an id without "A-", business for a refund over 500, permission for the export. Keep a search that finds nothing a success.',
      langs: { py: { start: ORDERS_PY_START, solution: ORDERS_PY }, ts: { start: ORDERS_TS_START, solution: ORDERS_TS } },
      checks: [
        { label: 'A-1001: the database timed out', call: tool('lookup_order', { order_id: 'A-1001' }), expect: cat('transient', true) },
        { label: '1002: malformed id', call: tool('lookup_order', { order_id: '1002' }, { id: 2 }), expect: cat('validation', false) },
        { label: 'Refund 900: over the limit', call: tool('refund', { order_id: 'A-1002', amount: 900 }, { id: 3 }), expect: cat('business', false) },
        { label: 'Export: not allowed', call: tool('export_customers', {}, { id: 4 }), expect: cat('permission', false) },
        { label: 'No orders for this email: still a success', call: tool('find_orders', { email: 'nobody@example.com' }, { id: 5 }), expect: { outcome: 'A result', at: { 'result.structuredContent.orders': [] } } },
        { label: 'A-1002 is found', call: tool('lookup_order', { order_id: 'A-1002' }, { id: 6 }), expect: { outcome: 'A result', contains: '80' } },
      ],
    },
    {
      type: 'choice', title: 'Two tools the model confuses', section: '4.3', concepts: ['describe'],
      story: 'A server has analyze_content ("Analyzes content") and analyze_document ("Analyzes a document"). Asked to summarise an uploaded report, or to pull prices from search results, the model picks either one.',
      prompt: 'Which change helps the model choose?',
      options: [
        { text: 'Split them by job, each description naming the input and what it is not for: extract_web_results, summarize_document, verify_claim', right: true, why: 'The model chooses from names and descriptions alone; distinct jobs and explicit boundaries remove the overlap.' },
        { text: 'Add "IMPORTANT: choose carefully" to both descriptions', why: 'Emphasis adds no information about which tool fits.' },
        { text: 'Rename them analyze_v1 and analyze_v2', why: 'The names say even less than before.' },
        { text: 'Give both an enum argument "mode" with ten values', why: 'It moves the confusion into an argument the model must also guess.' },
      ],
    },
  ],
};
