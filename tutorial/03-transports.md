# 3. Transports and headers

You will be able to:
- choose between stdio and Streamable HTTP for a server;
- write the HTTP headers a request needs, and predict the status code for each mistake;
- protect a local HTTP server from web pages, and cancel a request on either transport.

A **transport** is how the JSON-RPC messages from chapters 1 and 2 travel. The message bodies are
the same on both; what changes is framing, headers, cancellation and who starts the process
([Transports](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)).

| | stdio | Streamable HTTP |
|---|---|---|
| Who starts the server | the client, as a subprocess | the operator; it listens on a URL |
| Framing | one JSON message per line on stdin and stdout | one HTTP POST per message |
| Headers | none; everything is in the body | `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`, `Authorization` |
| Cancel a request | send `notifications/cancelled` | close the response stream |
| Typical use | a local tool for one person | a shared or remote server |

## 3.1 stdio

**Recorded.** The same `tools/call` as in chapter 1, over stdio. One line in, one line out:

```
stdin  <- {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "count_stock", "arguments": {"item": "apple"}, "_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}}}}
stdout -> {"jsonrpc":"2.0","id":1,"result":{"content":[{"text":"4","type":"text"}],"isError":false,"resultType":"complete","structuredContent":{"result":4},"_meta":{"io.modelcontextprotocol/serverInfo":{"name":"shop","version":""}}}}
```

Rules from the [stdio page](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio):
- Messages **MUST NOT** contain embedded newlines.
- The server **MUST NOT** write anything to stdout that is not an MCP message. A stray `print()` or
  `console.log()` corrupts the stream. Log to **stderr**.
- The client **SHOULD NOT** treat stderr output as an error.
- To shut down, the client closes the server's stdin, waits, then terminates the process.

Serving the chapter 1 server over stdio:

```python
if __name__ == '__main__':
    mcp.run()  # stdio
```

```js
// in a file of its own
import { serveStdio } from '@modelcontextprotocol/server/stdio';
serveStdio(createServer);
```

## 3.2 Streamable HTTP

The server exposes one endpoint, such as `https://example.com/mcp`, that accepts POST
([Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)).
Each message is its own POST. The client sends `Accept: application/json, text/event-stream`, and
the server answers either with one JSON object or with an SSE stream (server-sent events: a response
that stays open and delivers several messages, used for progress in chapter 7).

Every POST carries headers that repeat what the body says
([Standard Request Headers](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http#standard-request-headers)):

| Header | Copied from | Required for |
|---|---|---|
| `MCP-Protocol-Version` | `_meta` protocol version | every request |
| `Mcp-Method` | `method` | every request |
| `Mcp-Name` | `params.name` or `params.uri` | `tools/call`, `resources/read`, `prompts/get` |

Why repeat the body? A gateway, load balancer or rate limiter can route and meter on headers
without parsing JSON. That only works if the server refuses any request whose headers lie.

**Recorded** (Python server). One correct POST, then five changes:

| Sent | HTTP | Reply |
|---|---|---|
| Correct POST | 200 | the result |
| `Mcp-Name: drop_stock` but the body calls `count_stock` | 400 | `-32020` "mcp-name header does not match the request body's 'name' parameter" |
| `Mcp-Method` left out | 400 | `-32020` |
| HTTP GET instead of POST | 405 | empty |
| `Origin: https://evil.example` | 403 | "Invalid Origin header" |
| The same call over stdio | none | the result, as in 3.1 |

Other status codes the spec fixes
([key changes, minor item 16](https://modelcontextprotocol.io/specification/2026-07-28/changelog#minor-changes)):
`404` with `-32601` for a method the server does not implement; `400` for a missing required
`_meta` field or an undeclared capability; `202` with no body for an accepted notification.

A tool can also ask for one of its own arguments to be copied into a header, with the `x-mcp-header`
annotation on a property in its input schema, so that gateways can route on it
([x-mcp-header](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#x-mcp-header)).
The server must then check that header against the body, like `Mcp-Name`.

## 3.3 Origin checks and local servers

A web page the person visits can send requests to `http://127.0.0.1:...` on their machine. Using
DNS rebinding (making a hostile domain resolve to 127.0.0.1), it can even get past same-origin rules.
The spec's defence
([Security and endpoint rules](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)):

1. Servers **MUST** validate the `Origin` header and answer 403 if it is present and invalid.
2. Local servers **SHOULD** bind to 127.0.0.1, not 0.0.0.0.
3. Servers **SHOULD** authenticate every connection (chapter 8).

> **SDK versus spec.** Recorded: the Python server answered the foreign Origin with 403. The
> TypeScript `createMcpHandler(...)` in 2.6.0 **served it with 200**
> ([data/stations-ts.json](../data/stations-ts.json), concept `transport`, run 4). The SDK's own
> documentation comment says the entry point is "deliberately validation-free" and shows the fix:
>
> ```js
> import { hostHeaderValidationResponse, originValidationResponse,
>   localhostAllowedHostnames, localhostAllowedOrigins } from '@modelcontextprotocol/server';
>
> export default {
>   async fetch(request) {
>     const rejected =
>       hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
>       originValidationResponse(request, localhostAllowedOrigins());
>     return rejected ?? handler.fetch(request);
>   },
> };
> ```
>
> This fix is quoted from the SDK's type definitions; it was not recorded.

## 3.4 Cancellation and broken streams

From [Cancellation](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation#transport-specific-cancellation):

- **Streamable HTTP**: closing the response stream *is* the cancellation. The server **MUST** treat
  a disconnect as cancelling that request. No `notifications/cancelled` is expected.
- **stdio**: there is no per-request stream, so the client **MUST** send
  `{"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": 7, "reason": "..."}}`.
- Cancellation races with completion. A server may finish before the notice arrives; the client
  ignores any response that arrives after it cancelled.
- Set a timeout on every request you send. Progress notifications may reset it, but always keep a
  maximum.

This revision also removed stream resumption (`Last-Event-ID`). If an HTTP response stream breaks,
the in-flight request is lost. To retry, send a **new request with a new id**
([key changes, item 9](https://modelcontextprotocol.io/specification/2026-07-28/changelog#major-changes)).
So tools that change things should be safe to call twice, or should use a handle or an idempotency
key (chapter 6).

## Check yourself

1. Your stdio server works in the Inspector but a host reports "invalid JSON" at random. The code
   has `print("loaded config")` at startup. What is wrong?
2. A gateway routes `tools/call` by the `Mcp-Name` header to different backends. An attacker sends
   `Mcp-Name: read_public` with a body that calls `delete_all`. What must the backend do?
3. You run a TypeScript server on 127.0.0.1 for local use. What must you add, and why is binding to
   localhost not enough?
4. An HTTP stream drops halfway through a `tools/call` that charges a card. What does the client do,
   and what must the server design account for?

<details><summary>Answers</summary>

1. `print` writes to stdout, which carries only MCP messages. Log to stderr.
2. Reject it with HTTP 400 and `-32020` HeaderMismatch. The Python SDK does this (recorded).
3. An Origin (and Host) check in front of `createMcpHandler`, because any web page the person opens
   can send requests to localhost; DNS rebinding defeats the browser's own protection.
4. Send a new request with a new id; there is no resumption. The server must make the charge safe
   to retry, for example with an idempotency key argument, or the card may be charged twice.
</details>

## Read next in the spec

Continues in: [13.2 Framing: bytes, not characters](13-editor-protocols.md#132-framing-bytes-not-characters), [12.6 When MCP is the wrong tool](12-mcp-beyond-agents.md#126-when-mcp-is-the-wrong-tool), [15.5 Choosing a connection](15-api-styles.md#155-choosing-a-connection).

[stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio),
[Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http),
[Cancellation](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation).
