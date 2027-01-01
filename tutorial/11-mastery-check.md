# 11. Mastery check

Two parts. The scenario questions test judgement across all chapters, in the style of the Tool
Design and MCP Integration questions on the Claude Certified Architect - Foundations exam. The capstone makes you
build and test a server from scratch.

Answer each question before opening the answer. If you miss one, reread the chapter in brackets.

## Part 1: scenarios

**1.** A customer-support agent calls `lookup_order` and gets `isError: true` with the text
"Operation failed" for a database timeout, a malformed id and a permission problem. The agent retries
all three. What is the best fix?
- A. Tell the agent in the system prompt never to retry.
- B. Return a JSON-RPC error instead of `isError`.
- C. Return `isError` with a category and whether a retry can work in `structuredContent`, and a
  message written for the agent.
- D. Retry inside the server until the call succeeds.

**2.** An agent with 40 tools from six servers often calls `search_tickets` when it should call
`search_docs`. Which change helps most? (Pick two.)
- A. Give each subagent only the tools its role needs.
- B. Raise the model's temperature.
- C. Rewrite both descriptions to say what each searches, the input, and what it is not for.
- D. Force `tool_choice: {"type": "any"}` on Claude Opus 5.6.

**3.** A gateway caches `tools/list` results. The list is filtered by the caller's role, and the
server returns `cacheScope: "public"`. What happens?

**4.** A server behind a load balancer returns `input_required` for a confirmation. Retries that
reach another instance fail with "Invalid or expired requestState". What is the fix?

**5.** You must guarantee that the model never runs `drop_table` without a person's approval. Where
do you enforce it?
- A. The tool's description says "Ask the user first".
- B. `destructiveHint: true` on the tool.
- C. A PreToolUse hook or host permission rule that asks or denies, plus authorization on the server.
- D. The system prompt.

**6.** A local HTTP server in TypeScript uses `createMcpHandler`. A web page the person visits sends
it a `tools/call`. Recorded behaviour, and the fix?

**7.** A product catalogue of 300 items, each with a slug and a one-line summary, is exposed only as
`search_products(query)`. Agents often report "no such product" when one exists under another name.
What do you change?

**8.** A client sends a request with `MCP-Protocol-Version: 2026-07-28` in the header and
`2025-11-25` in `_meta`. What does the server answer?

**9.** A teammate commits `.mcp.json` with `"Authorization": "Bearer sk-live-..."`. What two things do
you do?

**10.** An MCP server calls a billing API on the user's behalf. Should it reuse the bearer token
from the MCP request?

**11.** A `tools/call` streaming progress over HTTP loses its connection after 40 seconds. How does
the client get the result?

**12.** A Python tool is typed `years: int` with `ge=1`. A client sends `"years": "3"`. What happens
in Python 2.4.1 and in TypeScript 2.6.0 (`z.number().int().min(1)`)?

<details><summary>Answers</summary>

1. **C.** The agent needs to tell "retry" from "fix the input" from "hand over"; only structured
   failure details allow that. B makes it worse: a protocol error is less actionable (4.4, 4.5).
2. **A and C.** Fewer, distinct tools and clear descriptions. D is rejected with HTTP 400 on that
   model (4.3, 9.2, 9.3).
3. The gateway may serve one user's filtered list to another user. A filtered list must be
   `"private"` (5.3).
4. Configure the same `RequestStateSecurity` keys on every instance, so any instance can check the
   state. Keep the expiry and binding checks (6.3).
5. **C.** Descriptions, annotations and prompts are all things the model or server may ignore or
   get wrong. Code in the host, and a check on the server, are deterministic (8.1, 9.5).
6. Recorded: it serves the call with HTTP 200. Put `originValidationResponse` and
   `hostHeaderValidationResponse` in front of the handler and bind to 127.0.0.1 (3.3).
7. Add the catalogue as a resource (slug, name, summary) the host can attach, and keep search for
   the long tail. Also make the search description say what it matches (5.1).
8. HTTP 400 with `-32020` HeaderMismatch (recorded, 2.2).
9. Rotate the token at once, and replace the value with `${VAR}` so each person's environment
   supplies it (9.4).
10. No. That is token passthrough. It must get its own token for the billing API (8.2).
11. It cannot resume the stream. It sends the request again with a new id, so the tool must be safe
    to repeat; for long work, use a task (3.4, 10.1).
12. Python converts it and runs the function; TypeScript refuses it with an `isError` result that
    says it expected a number (recorded, 4.1).
</details>

## Part 2: capstone, a trading desk server

Build a server named `desk` in Python or TypeScript, one step at a time. After each step, send the
requests listed and check the replies. Use the
[MCP Inspector](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector), or a script like
[record/build.py](../archive/record/build.py) that posts JSON-RPC to your server.

Terms: a **quote** is the current price at which you can buy or sell; an **order** is an instruction
to buy or sell; a **position** is how much of something an account holds.

| Step | Build | Send | Expect |
|---|---|---|---|
| 1 | a tool `get_quote(symbol)` returning buy 41.6 and sell 41.4 for ACME | `tools/call get_quote {"symbol": "ACME"}` | a result containing `41.6` |
| 2 | an unknown symbol is a tool error that names it and says what to try | `get_quote {"symbol": "NOPE"}` | `isError: true`, text contains `NOPE` |
| 3 | `place_order(symbol, quantity)`, quantity 1 to 10000 **in the schema** | quantity 500, then 0, then 20000 | a result with `o-1`; then two `isError` results, your code never ran |
| 4 | a resource `positions://{account}` | `resources/read positions://a-3` | contents `ACME 500` |
| 5 | `place_order` asks the person first | the call, then a retry with `ok: true` | `input_required`, then a result with `o-1` |

These are the steps of McPhee's guided build. The requests and expected outcomes were recorded
against a reference solution ([data/build.json](../data/build.json)).

<details><summary>Reference solution (Python, recorded)</summary>

```python
from typing import Annotated
from pydantic import Field
from pydantic import BaseModel
from mcp.server.mcpserver import Elicit, Resolve
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer("desk")
PRICES = {"ACME": (41.6, 41.4)}

@mcp.tool(description="Current buy and sell price for a symbol")
def get_quote(symbol: str) -> dict:
    if symbol not in PRICES:
        raise ToolError(f"Unknown symbol {symbol}. Try ACME.")
    buy, sell = PRICES[symbol]
    return {"buy": buy, "sell": sell}

class Confirm(BaseModel):
    ok: bool

def ask(symbol: str, quantity: int) -> Elicit[Confirm]:
    return Elicit(f"Buy {quantity} {symbol}?", Confirm)

@mcp.tool(description="Place an order")
def place_order(symbol: str, quantity: Annotated[int, Field(ge=1, le=10000)],
                answer: Annotated[Confirm, Resolve(ask)]) -> dict:
    # Runs only after the person has answered
    if not answer.ok:
        return {"placed": False}
    return {"order_id": "o-1"}

@mcp.resource("positions://{account}", description="What an account holds")
def positions(account: str) -> str:
    return "ACME 500"
```

The TypeScript solution is in [data/build.json](../data/build.json) under each step's `ts.solution`.
</details>

### Going further: make it production-grade

Each item below uses one chapter. None has a recorded answer; check each one by sending requests
and reading the replies, as the chapters do.

1. **Descriptions (4.3).** Rewrite both tool descriptions so a model knows the input format, the
   limits and what each tool is not for.
2. **Structured output (4.2).** Make `get_quote` return `structuredContent` with an output schema,
   and keep a text version.
3. **Errors an agent can act on (4.5).** Return `errorCategory` and `isRetryable` for an unknown
   symbol (`validation`) and for a simulated market-data outage (`transient`).
4. **Handles (6.1).** Replace the fixed `o-1` with a random order id kept in a shared store, add
   `cancel_order(order_id)`, and refuse ids the caller does not own.
5. **Single use (6.3).** Make a confirmed order impossible to place twice by replaying the retry.
6. **Caching (5.3).** Give `positions://{account}` a short TTL with `cacheScope: "private"`, and
   explain why `public` would be a data leak.
7. **Transport and auth (3, 8).** Serve it over HTTP on 127.0.0.1 with an Origin check and bearer
   tokens whose audience and scope (`trade`) you verify. Show the 401 and the 403.
8. **Host side (9).** Connect it to Claude Code in project scope with the token as `${DESK_TOKEN}`,
   and add a PreToolUse hook on `mcp__desk__place_order` that denies quantities over 1000.

## Where next

Lessons 1 to 11 cover MCP itself. Three tracks build on them:

| Track | Lessons | Starts with |
|---|---|---|
| MCP beyond agents | 12 | [12.1 A protocol, not an AI feature](12-mcp-beyond-agents.md#121-a-protocol-not-an-ai-feature) |
| Other protocols | 13 to 15 | [13.1 The Language Server Protocol](13-editor-protocols.md#131-the-language-server-protocol) |
| Production and enterprise | 16 to 19 | [16.1 Discovery from the first 401](16-identity-and-access.md#161-discovery-from-the-first-401) |

Read lesson 12 first. Lessons 13 to 15 and lessons 16 to 18 can be read in either order; lesson 19
checks all of them.
