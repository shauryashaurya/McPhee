# 7. Streams: progress and subscriptions

You will be able to:
- send and receive progress during a long call;
- learn that a server's tools or resources changed without polling;
- say which stream a notification travels on, on each transport.

Notifications (chapter 1) are messages without an id. This revision allows only two places for
server-to-client notifications:

| Kind | Travels on | Examples |
|---|---|---|
| Request-scoped | the response stream of the request it is about | `notifications/progress`, `notifications/message` (logs) |
| Change notifications | the stream of one `subscriptions/listen` request | `notifications/tools/list_changed`, `notifications/resources/updated` |

There is no other channel. The old HTTP GET stream was removed
([key changes, item 4](https://modelcontextprotocol.io/specification/2026-07-28/changelog#major-changes)).

## 7.1 Progress

A client that wants progress puts a `progressToken` in the request's `_meta`. The token must be a
string or integer, unique among the client's active requests. The server **MAY** then send
`notifications/progress` with that token, a `progress` value that increases each time, an optional
`total` and an optional `message`
([Progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress)).

```python
from mcp.server import MCPServer
from mcp.server.mcpserver import Context

mcp = MCPServer("jobs")

@mcp.tool(description="Index three files")
async def index_files(ctx: Context) -> str:
    for done in (1, 2, 3):
        await ctx.report_progress(done, 3)
    return "indexed"
```

```js
server.registerTool('index_files', { description: 'Index three files', inputSchema: z.object({}) },
  async (_args, ctx) => {
    const token = ctx.mcpReq._meta?.progressToken;
    for (const done of [1, 2, 3]) {
      if (token !== undefined) await ctx.mcpReq.notify({ method: 'notifications/progress',
        params: { progressToken: token, progress: done, total: 3 } });
    }
    return ({ content: [{ type: 'text', text: 'indexed' }] });
  });
```

**Recorded** (Python). With `"progressToken": "p1"` in `_meta`, the HTTP response was an SSE stream.
The recorder collected its events into this list, in order (the final result is trimmed):

```json
[
  { "jsonrpc": "2.0", "method": "notifications/progress", "params": { "progressToken": "p1", "progress": 1, "total": 3 } },
  { "jsonrpc": "2.0", "method": "notifications/progress", "params": { "progressToken": "p1", "progress": 2, "total": 3 } },
  { "jsonrpc": "2.0", "method": "notifications/progress", "params": { "progressToken": "p1", "progress": 3, "total": 3 } },
  { "jsonrpc": "2.0", "id": 1, "result": { "content": [{ "text": "indexed", "type": "text" }], "resultType": "complete" } }
]
```

Without a `progressToken`, the same tool returned only the result: `ctx.report_progress` did
nothing. In TypeScript you check for the token yourself, as the code above does.

Practical rules:
- Progress notifications stop when the response is sent.
- Rate-limit them; a notification per row of a million-row job floods the client.
- A client **MAY** reset its timeout when progress arrives, but keeps a maximum
  ([Timeouts](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation#timeouts)).
- Logs work the same way: a client asks for them per request with `io.modelcontextprotocol/logLevel`
  in `_meta`, and a server **MUST NOT** send `notifications/message` for requests that did not ask.
  Logging is deprecated in favour of stderr and OpenTelemetry (chapter 10).

## 7.2 Subscriptions

`subscriptions/listen` is one long request whose response stays open and delivers the change
notifications the client opted into
([Subscriptions](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/subscriptions)).
The filter has four optional fields: `toolsListChanged`, `promptsListChanged`,
`resourcesListChanged` and `resourceSubscriptions` (a list of resource URIs).

```python
@mcp.tool(description="Enable the export tool")
async def enable_export(ctx: Context) -> str:
    await ctx.notify_tools_changed()
    return "enabled"
```

```js
server.registerTool('enable_export', { description: 'Enable the export tool', inputSchema: z.object({}) },
  async () => {
    // Each request gets a fresh server, so tell listeners through the handler's bus
    handler.notify.toolsChanged();
    return ({ content: [{ type: 'text', text: 'enabled' }] });
  });

export const handler = createMcpHandler(createServer);
```

**Recorded** (Python). The client opens a stream for tool list changes, then another request calls
`enable_export`:

```jsonc
// client opens the stream, id 1
{ "jsonrpc": "2.0", "id": 1, "method": "subscriptions/listen",
  "params": { "notifications": { "toolsListChanged": true }, "_meta": { /* version, capabilities */ } } }

// the stream delivers, first the acknowledgement
{ "jsonrpc": "2.0", "method": "notifications/subscriptions/acknowledged",
  "params": { "_meta": { "io.modelcontextprotocol/subscriptionId": 1 },
              "notifications": { "toolsListChanged": true } } }
// then, after enable_export ran
{ "jsonrpc": "2.0", "method": "notifications/tools/list_changed",
  "params": { "_meta": { "io.modelcontextprotocol/subscriptionId": 1 } } }
```

When the client had opted into prompt list changes only, the same tool change delivered no change notification to
it (recorded).

Read the messages carefully:
- The acknowledgement comes first and lists what the server **agreed** to send; unsupported types
  are left out. Compare it with what you asked for.
- `subscriptionId` is the JSON-RPC id of the `subscriptions/listen` request. On stdio all
  subscriptions share one channel, so clients **MUST** use it to tell streams apart.
- The notification carries no data. It means "what you cached is stale": call `tools/list` again.
  This is how notifications and the TTLs of chapter 5 work together.
- To stop listening on HTTP, close the stream. On stdio, send `notifications/cancelled` for the
  listen request's id. A server that ends a subscription itself sends `notifications/cancelled` for
  it; that is the only time a server may send one.

> **SDK versus SDK.** In TypeScript, `createMcpHandler` builds a new `McpServer` per request, so a
> tool cannot notify listeners through its own server object. Change notifications go through the
> handler's `notify` ([docs/DATA.md](../archive/docs/DATA.md)). In Python the tool calls
> `ctx.notify_tools_changed()`.

## Check yourself

1. A client sends a long `tools/call` without a `progressToken`. Can the server send progress?
2. On stdio, a client has two `subscriptions/listen` requests open, ids 4 and 9. A
   `notifications/resources/updated` arrives. How does it know which subscription it belongs to?
3. After `notifications/tools/list_changed`, what must the client do to learn what changed?
4. Why are change notifications not sent on the response stream of the `tools/call` that caused
   the change?

<details><summary>Answers</summary>

1. No. Progress is opt-in per request through the token.
2. From `_meta["io.modelcontextprotocol/subscriptionId"]`, which is 4 or 9.
3. Call `tools/list` again. The notification carries no data.
4. The change matters to every listener, not just the caller, and the caller's stream ends with
   its response. Change notifications belong to subscription streams, which clients open on purpose.
</details>

## Read next in the spec

Continues in: [14.3 Tasks, messages and artifacts](14-agent-protocols.md#143-tasks-messages-and-artifacts), [15.4 Events: webhooks, AsyncAPI and CloudEvents](15-api-styles.md#154-events-webhooks-asyncapi-and-cloudevents).

[Progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress),
[Subscriptions](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/subscriptions),
[Logging](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/logging).
