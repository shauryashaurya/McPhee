# 4. Designing tools

You will be able to:
- put limits in a tool's input schema so bad arguments never reach your function;
- return structured output that code can use;
- write descriptions a model can choose between;
- report failures so that a model, or an agent loop, knows what to do next.

A **tool** is a function the model may ask to call. Its definition, as `tools/list` returns it,
has a `name`, a `description`, an `inputSchema`, optionally an `outputSchema` and `annotations`
([Tool](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#tool)). Names
**SHOULD** be 1 to 128 characters of letters, digits, `_`, `-` and `.`, and are unique only within
one server ([Tool Names](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#tool-names)).

## 4.1 Input schemas: refuse before your code runs

`inputSchema` is a [JSON Schema 2020-12](https://json-schema.org/draft/2020-12) object. Both SDKs
build it from your code and validate the arguments against it before calling your function.

```python
from typing import Annotated
from pydantic import Field
from mcp.server import MCPServer

mcp = MCPServer("loan")

@mcp.tool(description="Monthly payment for a loan")
def payment(amount: float, years: Annotated[int, Field(ge=1, le=5)]) -> float:
    return round(amount / (years * 12), 2)
```

```js
server.registerTool('payment',
  { description: 'Monthly payment for a loan',
    inputSchema: z.object({ amount: z.number(), years: z.number().int().min(1).max(5) }) },
  async ({ amount, years }) => ({ content: [{ type: 'text', text: String(Math.round(amount / (years * 12) * 100) / 100) }] }));
```

**Recorded.** `payment` called with `amount: 1200` and different `years`:

| `years` | Python `mcp` 2.4.1 | TypeScript 2.6.0 |
|---|---|---|
| `3` | runs: `33.33` | runs: `33.33` |
| `0` | refused, `isError` | refused, `isError` |
| `9` | refused, `isError` | refused, `isError` |
| `"3"` (a string) | **runs**: converted to 3 | refused: "expected number, received string" |
| `"three"` | refused | refused |
| left out | refused | refused |

The Python refusal for `years: 0` is a tool result, not a protocol error, so the model can read it
and try again:

```json
"result": {
  "content": [{ "type": "text",
    "text": "Error executing tool payment: 1 validation error for paymentArguments\nyears\n  Input should be greater than or equal to 1 [type=greater_than_equal]\n    For further information visit https://errors.pydantic.dev/2.14/v/greater_than_equal" }],
  "isError": true,
  "resultType": "complete"
}
```

Lessons:
- Put every limit you care about in the schema (`ge`, `le`, `min`, `max`, `enum`, `pattern`), not in
  an `if` inside the function. The model sees the schema in `tools/list`, so it can avoid the mistake
  in the first place.
- Do not rely on the schema for strict types in Python: pydantic converts `"3"` to `3`. If a string
  must be refused, check it in your code and send a test request like the one above to confirm.
- Validate again inside the function for anything the schema cannot say, such as "this account
  belongs to the caller".

## 4.2 Output: content and structuredContent

A tool result has `content` (blocks a model reads) and optionally `structuredContent` (JSON that code
can use), described by the tool's `outputSchema`
([Output Schema](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#output-schema)).
When a tool declares an `outputSchema`, its `structuredContent` must match it.

**Recorded.** What each SDK did with the chapter 1 `count_stock` tool:

| | Python `def count_stock(item: str) -> int` | TypeScript, handler returns only `content` |
|---|---|---|
| `outputSchema` in `tools/list` | `{"type": "object", "properties": {"result": {"type": "integer"}}, "required": ["result"]}` | none |
| result | `content: [{"type": "text", "text": "4"}]`, `structuredContent: {"result": 4}` | `content` only |

Python wraps a plain return value as `{"result": ...}`. Two Python behaviours recorded in
[docs/DATA.md](../archive/docs/DATA.md): a function annotated `-> dict` returns text content only, with no
`structuredContent`; `-> list[str]` gets `{"result": [...]}`. To control both fields yourself,
return a `CallToolResult`:

```python
from mcp.types import CallToolResult, TextContent

def ok(data):
    return CallToolResult(content=[TextContent(type="text", text=str(data))], structuredContent=data)
```

In TypeScript, return `structuredContent` next to `content` and declare `outputSchema` in the tool's
config. Always keep a text version in `content`: not every host passes structured output to the model.

## 4.3 Descriptions decide which tool the model picks

The model chooses a tool from its name, description and schema; it does not read your code.
Anthropic's guidance is to say what the tool does, what input it expects, when to use it and when
not to ([Best practices for tool definitions](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#best-practices-for-tool-definitions)).

**Recorded** server, **simulated** choice (no model ran; the choice follows that guidance).
Version 1 has two vague, overlapping tools:

```python
@mcp.tool(description="Analyzes content")
def analyze_content(content: str) -> str: ...

@mcp.tool(description="Analyzes a document")
def analyze_document(document_id: str) -> str: ...
```

Version 2 splits them by job and names the input and the boundary:

```python
@mcp.tool(description="Pull prices, product names and dates out of web search results. "
          "Input: the raw results returned by a web search. Not for uploaded files.")
def extract_web_results(results: str) -> str: ...

@mcp.tool(description="Summarise an uploaded document (PDF or Word) in a few paragraphs. "
          "Input: the document id, such as doc-7. Use for reports and contracts, not web pages.")
def summarize_document(document_id: str) -> str: ...

@mcp.tool(description="Check one claim against an uploaded document and quote the passage that "
          "supports or contradicts it. Input: the claim and the document id.")
def verify_claim(claim: str, document_id: str) -> str: ...
```

| The person asks | Version 1 | Version 2 |
|---|---|---|
| Summarise the uploaded Q3 report (doc-7) | a guess: `analyze_document` | `summarize_document` |
| Pull the prices out of these search results | a guess: either tool | `extract_web_results` |
| Does doc-7 really say revenue grew 12%? | a guess: no tool checks claims | `verify_claim` |
| What is the weather in Leeds? | no tool fits | no tool fits |

Rules of thumb:
- One tool per job. If two descriptions could both be true for a request, split or merge them.
- Name the input format with an example (`such as doc-7`, `such as A-1002`).
- Say what the tool is *not* for.
- State side effects and limits: "Refunds over 500 are refused".
- If the tool creates state, state its lifetime (section 6.1).

## 4.4 Two kinds of error

[Error Handling](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#error-handling)
separates:

- **Protocol errors**: JSON-RPC `error` responses for an unknown tool, a malformed request or a
  server fault. A model is unlikely to fix these.
- **Tool execution errors**: a normal `result` with `isError: true` and a message, for failed API
  calls, bad input values and business rules. Clients **SHOULD** pass these to the model so it can
  correct itself.

```python
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer("bank")

@mcp.tool(description="Withdraw money")
def withdraw(amount: int) -> str:
    if amount > 100:
        raise ToolError("Limit is 100 per withdrawal.")
    if amount == 13:
        raise RuntimeError("db password is hunter2")
    return "done"
```

```js
server.registerTool('withdraw',
  { description: 'Withdraw money', inputSchema: z.object({ amount: z.number().int() }) },
  async ({ amount }) => {
    if (amount > 100) return { isError: true, content: [{ type: 'text', text: 'Limit is 100 per withdrawal.' }] };
    if (amount === 13) throw new Error('db password is hunter2');
    return ({ content: [{ type: 'text', text: 'done' }] });
  });
```

**Recorded:**

| Call | Python | TypeScript |
|---|---|---|
| withdraw 50 | result `done` | result `done` |
| withdraw 500 | `isError`: "Error executing tool withdraw: Limit is 100 per withdrawal." | `isError`: "Limit is 100 per withdrawal." |
| withdraw 13 (the code crashes) | `isError`: "Error executing tool withdraw" | `isError`: **"db password is hunter2"** |
| call `deposit`, which does not exist | `isError`: "Unknown tool: deposit" | JSON-RPC error `-32602` "Tool deposit not found" |

Two things to take from this table:

1. **Exception text can leak.** Python hides the text of an unexpected exception and forwards only
   `ToolError` messages. The TypeScript SDK 2.6.0 forwarded the raw exception message to the client,
   and from there to the model and possibly the person. In TypeScript, catch exceptions yourself and
   return a message you wrote.
2. **The SDKs disagree on unknown tools.**

> **SDK versus spec.** The spec lists "Unknown tool" under protocol errors and shows it as a JSON-RPC
> error with `-32602`. The TypeScript SDK does this. The Python SDK 2.4.1 returns a tool result with
> `isError: true` instead ([docs/DATA.md](../archive/docs/DATA.md)). A client must handle both.

## 4.5 Errors an agent can act on

An agent loop has four useful reactions to a failed call: retry, fix the input, explain to the
person, or hand over to someone else. The words "Operation failed" allow none of them.

A common convention is to put the failure's category and whether a retry can work into
`structuredContent` next to `isError`. **This is a convention, not a spec field**: `errorCategory`
and `isRetryable` are names your server and your agent agree on.

```python
def failed(category, retryable, message):
    # isError says the call failed; the details say what the agent can do about it
    return CallToolResult(isError=True, content=[TextContent(type="text", text=message)],
        structuredContent={"errorCategory": category, "isRetryable": retryable, "message": message})

@mcp.tool(description="Look up one order by id, such as A-1002")
def lookup_order(order_id: str) -> CallToolResult:
    if not order_id.startswith("A-"):
        return failed("validation", False, "Order ids look like A-1002.")
    if order_id == "A-1001":  # stands in for an order on a database shard that is down
        return failed("transient", True, "The order database timed out. Try again in a few seconds.")
    return ok(ORDERS[order_id])

@mcp.tool(description="Find the orders placed with an email address")
def find_orders(email: str) -> CallToolResult:
    # No match is a successful search with an empty answer, not a failure
    return ok({"orders": [k for k, v in ORDERS.items() if v.get("email") == email]})
```

**Recorded** reply for the database outage:

```json
"result": {
  "content": [{ "type": "text", "text": "The order database timed out. Try again in a few seconds." }],
  "isError": true,
  "resultType": "complete",
  "structuredContent": { "errorCategory": "transient", "isRetryable": true,
                         "message": "The order database timed out. Try again in a few seconds." }
}
```

| Failure | `errorCategory` | `isRetryable` | What the agent should do |
|---|---|---|---|
| Database timed out | `transient` | true | retry after a pause |
| Order id `1002` without `A-` | `validation` | false | fix the input, then call again |
| Refund 900, over the 500 limit | `business` | false | explain the rule, offer to escalate |
| Export all customers | `permission` | false | hand over to a person or another agent |
| Search finds no orders | not an error | | say that nothing was found |

The last row matters as much as the others: an empty search is a **success** with an empty list.
Reporting it as an error makes the agent retry or apologise for an outage that did not happen.

The same pattern works in TypeScript by returning
`{ isError: true, content: [...], structuredContent: { errorCategory, isRetryable, message } }`
([data/agents-ts.json](../data/agents-ts.json), concept `errdata`).

## Check yourself

1. A tool takes `quantity` from 1 to 10000. Where do you put that limit, and what does the model see
   when it sends 0?
2. Your Python tool is typed `-> dict` and a client complains there is no `structuredContent`. Why,
   and what is the fix?
3. A search tool and a lookup tool both say "Finds records". What goes wrong, and how do you fix it?
4. A TypeScript tool calls a database driver that throws `Error("connection to 10.0.3.7:5432 failed
   for user admin")`. What does the client receive, and what should you change?
5. `find_customer` finds nobody. Should it return `isError: true`?

<details><summary>Answers</summary>

1. In the input schema (`Field(ge=1, le=10000)` or `z.number().int().min(1).max(10000)`). The call
   is refused before your code runs, with an `isError` result that names the limit.
2. Python's `mcp` 2.4.1 produces text content only for `-> dict` (recorded). Return a
   `CallToolResult` with `structuredContent` set, as the `ok()` helper in 4.2 does. Check the result
   by sending a real `tools/call`, not by reading the code.
3. The model cannot tell which to use and picks by guesswork. Give each a distinct job, input
   format and "not for" clause, or merge them.
4. The raw message, including the host and user name (recorded behaviour of 2.6.0). Catch the
   exception and return your own `isError` message, with a category such as `transient`.
5. No. It succeeded and found nothing; return an empty list.
</details>

## Read next

Continues in: [12.4 Wrapping an existing API](12-mcp-beyond-agents.md#124-wrapping-an-existing-api), [17.2 Retries, idempotency and backoff](17-running-at-scale.md#172-retries-idempotency-and-backoff), [17.4 Evaluating tool use](17-running-at-scale.md#174-evaluating-tool-use).

[Tools in the spec](https://modelcontextprotocol.io/specification/2026-07-28/server/tools),
[JSON Schema usage in MCP](https://modelcontextprotocol.io/specification/2026-07-28/basic#json-schema-usage),
[Defining tools for Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).
