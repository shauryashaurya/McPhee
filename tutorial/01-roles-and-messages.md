# 1. Who talks to whom

You will be able to:
- name the four parties in an MCP exchange and say what each may and may not do;
- read any MCP message and say whether it is a request, a result, an error or a notification;
- decide whether something you expose should be a tool, a resource or a prompt.

## 1.1 Host, client, server

The [architecture page](https://modelcontextprotocol.io/specification/2026-07-28/architecture)
defines three software roles. A fourth party, the model, sits inside one of them.

- **Host**: the application the person uses, such as Claude Code, Claude Desktop or your own agent.
  It runs or calls the model, decides which servers to connect, asks the person for consent, and
  merges what all its servers offer.
- **Client**: a connector the host creates, one per server. It attaches the protocol version and
  capabilities to every request and routes messages for that one server.
- **Server**: a program that exposes capabilities (tools, resources, prompts). It can run as a
  local process or a remote service.
- **Model**: the language model. It never talks to a server. It sees tool definitions that the
  host puts in its context, and it can only *propose* a tool call. The host decides whether the call
  happens, and its client sends it.

```
 person --> HOST (runs the model) --+-- client A --> server A (files)
                                    +-- client B --> server B (orders API)
```

Follow one question through the roles: a person asks "How many apples are in stock?"

| Step | Who | What happens |
|---|---|---|
| 1 | Host, through client | Sends `tools/list` to the shop server and gets the definition of `count_stock` |
| 2 | Host | Puts that definition in the model's context, next to the question |
| 3 | Model | Proposes a call: `count_stock` with `{"item": "apple"}` |
| 4 | Host | Checks its policy. It may ask the person first |
| 5 | Client | Sends `tools/call` to the server |
| 6 | Server | Runs `count_stock` and returns the result |
| 7 | Host | Gives the result to the model, which writes the answer |

Steps 2, 3, 4 and 7 never appear on the wire between client and server. That is why the protocol
cannot stop a model from being misled; only the host can (chapter 8).

## 1.2 The server behind this chapter

This server was run for every message in this chapter. The Python and TypeScript versions expose the
same three things.

```python
from mcp.server import MCPServer

mcp = MCPServer("shop")

@mcp.tool(description="Count stock of an item")
def count_stock(item: str) -> int:
    return 4

@mcp.resource("catalog://items", description="The item list")
def catalog() -> str:
    return "apple, pear"

@mcp.prompt(description="Draft a restock note")
def restock(item: str) -> str:
    return f"Write a restock note for {item}."
```

```js
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

export function createServer() {
  const server = new McpServer({ name: 'shop', version: '1.0.0' });
  server.registerTool('count_stock',
    { description: 'Count stock of an item', inputSchema: z.object({ item: z.string() }) },
    async () => ({ content: [{ type: 'text', text: '4' }] }));
  server.registerResource('catalog', 'catalog://items', { description: 'The item list' },
    async (uri) => ({ contents: [{ uri: uri.href, text: 'apple, pear' }] }));
  server.registerPrompt('restock',
    { description: 'Draft a restock note', argsSchema: z.object({ item: z.string() }) },
    async ({ item }) => ({ messages: [{ role: 'user', content: { type: 'text', text: `Write a restock note for ${item}.` } }] }));
  return server;
}
```

Notice that Python derives the input schema from the type hints (`item: str`) and the output schema
from the return type (`-> int`). TypeScript takes the input schema from zod and, here, declares no
output schema. Section 4.2 shows what that changes.

## 1.3 JSON-RPC: four shapes

MCP messages are [JSON-RPC 2.0](https://www.jsonrpc.org/specification) objects. The
[basic protocol page](https://modelcontextprotocol.io/specification/2026-07-28/basic) uses exactly
these shapes:

| Shape | Has `id` | Has `method` | Has `result` or `error` | Answered? |
|---|---|---|---|---|
| Request | yes | yes | no | yes, once |
| Result response | same `id` as the request | no | `result` | no |
| Error response | same `id`, or `null` if it could not be read | no | `error` with `code` and `message` | no |
| Notification | **no** | yes | no | never |

**Recorded** (Python server, over HTTP). A request and its result. Note the `id` coming back.

```jsonc
// client sends
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "count_stock",
    "arguments": { "item": "apple" },
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
// server answers, HTTP 200
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [{ "text": "4", "type": "text" }],
    "isError": false,
    "resultType": "complete",
    "structuredContent": { "result": 4 },
    "_meta": { "io.modelcontextprotocol/serverInfo": { "name": "shop", "version": "" } }
  }
}
```

Fields you will see in every chapter:
- `params._meta`: metadata that travels with the request. Chapter 2 explains the two keys here.
- `result.resultType`: `"complete"` for a final result. Chapter 6 introduces `"input_required"`.
- `result.content`: what a model reads, as a list of typed blocks (text, image, audio, resource links).
- `result.structuredContent`: the same answer as JSON that code can use, described by the tool's
  `outputSchema` ([Structured Content](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#structured-content)).

**Recorded.** Three ways a request can go wrong or need no answer:

```jsonc
// 1. a method that does not exist: HTTP 404
{ "jsonrpc": "2.0", "id": 1,
  "error": { "code": -32601, "message": "Method not found", "data": "tools/destroy" } }

// 2. a notification (no id), notifications/cancelled: HTTP 202 and an empty body

// 3. broken JSON, {"jsonrpc": "2.0", "id": 1,   : HTTP 400
{ "jsonrpc": "2.0", "error": { "code": -32700, "message": "Parse error" }, "id": null }
```

In case 3 the server could not read the `id`, so it answers with `"id": null`. A client that matches
responses by id must handle that. In case 2 nothing answers, so a client must never wait for a
reply to a notification.

The standard JSON-RPC codes are `-32700` parse error, `-32600` invalid request, `-32601` method not
found, `-32602` invalid params and `-32603` internal error. MCP adds its own codes in `-32020` to
`-32099` ([Error Codes](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#error-codes));
you meet them in chapter 2.

## 1.4 Tools, resources, prompts: who chooses

The three server primitives differ by **who decides to use them**
([tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools),
[resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources),
[prompts](https://modelcontextprotocol.io/specification/2026-07-28/server/prompts)).

| Primitive | Chosen by | Listed with | Used with | Use it for |
|---|---|---|---|---|
| Tool | the model | `tools/list` | `tools/call` | actions and lookups the model decides on mid-task |
| Resource | the application | `resources/list`, `resources/templates/list` | `resources/read` | context the host attaches, such as a file or a catalogue |
| Prompt | the person | `prompts/list` | `prompts/get` | a task a person starts on purpose, often from a menu or slash command |

**Recorded.** The same server answering each:

```jsonc
// resources/read, uri catalog://items
"result": { "contents": [{ "mimeType": "text/plain", "text": "apple, pear", "uri": "catalog://items" }],
            "resultType": "complete", "ttlMs": 0, "cacheScope": "private" /* chapter 5 */ }

// prompts/get, name restock, arguments {"item": "apple"}
"result": { "description": "Draft a restock note",
            "messages": [{ "role": "user", "content": { "type": "text", "text": "Write a restock note for apple." } }],
            "resultType": "complete" }
```

A prompt does not run anything on the server; it returns messages for the host to place in the
conversation. A resource is data; reading it should not change anything.

The choice matters because it decides who pays the cost of a mistake. A catalogue exposed only as a
search tool makes the model guess search terms; the same catalogue as a resource lets the host
attach it once (section 5.1).

## Check yourself

1. The model wants to delete a file. Which party sends `tools/call`, and which party could stop it?
2. A message has `"method": "notifications/progress"` and no `id`. What should the receiver send back?
3. You want the person to be able to pick "Summarise this week's incidents" from a menu. Which
   primitive?
4. A response arrives with `"id": null` and code `-32700`. What went wrong, and on which side?

<details><summary>Answers</summary>

1. The host's client sends it; the host could stop it, for example by asking the person. The model
   only proposes the call.
2. Nothing. Notifications are never answered.
3. A prompt: it is started by a person on purpose.
4. The server could not parse the JSON the client sent, so it could not read the id. The bug is in
   whatever produced the request body.
</details>

## Read next in the spec

Continues in: [12.1 A protocol, not an AI feature](12-mcp-beyond-agents.md#121-a-protocol-not-an-ai-feature), [13.1 The Language Server Protocol](13-editor-protocols.md#131-the-language-server-protocol).

[Architecture](https://modelcontextprotocol.io/specification/2026-07-28/architecture),
[Basic protocol: messages](https://modelcontextprotocol.io/specification/2026-07-28/basic),
[Server overview](https://modelcontextprotocol.io/specification/2026-07-28/server).
