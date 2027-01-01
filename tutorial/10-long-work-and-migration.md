# 10. Long work and migration

You will be able to:
- run work that outlasts a request with the Tasks extension;
- move a server and a client from the 2025-11-25 protocol to 2026-07-28;
- replace features that this revision deprecates.

## 10.1 The Tasks extension

Some calls take minutes: a CI run, a batch job, a human approval. Holding an HTTP response open that
long hits timeouts, and a dropped stream loses the request (chapter 3). **Tasks** let a server
return a durable handle instead, which the client polls
([Tasks overview](https://modelcontextprotocol.io/extensions/tasks/overview); full text in the
[ext-tasks repository](https://github.com/modelcontextprotocol/ext-tasks)).

Tasks are an **extension**, not part of the core protocol. Extensions are negotiated through an
`extensions` field in the capabilities
([Extension Negotiation](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning#extension-negotiation)).

How it works, from the overview:
1. The client declares `io.modelcontextprotocol/tasks` in the request's capabilities; the server
   advertises it in `server/discover`.
2. For a long request, the server creates the task durably, then returns a result with
   `resultType: "task"`, a `taskId`, a status, a TTL and a suggested polling interval.
3. The client polls `tasks/get`. Statuses are `working`, `input_required`, `completed`, `failed` and
   `cancelled`.
4. If the task needs input, `tasks/get` includes `inputRequests` (as in chapter 6) and the client
   answers with `tasks/update`.
5. On `completed`, `result` holds what the original request would have returned. On `failed`,
   `error` holds the JSON-RPC error.
6. The client may send `tasks/cancel`; the server is not obliged to stop.

**Simulated** (the Python SDK 2.4.1 has no built-in Tasks implementation, so no server produced
these; they follow the overview):

```jsonc
// tools/call with "clientCapabilities": { "extensions": { "io.modelcontextprotocol/tasks": {} } }
"result": { "resultType": "task", "status": "working", "taskId": "t-81", "ttlMs": 600000, "pollIntervalMs": 2000 }

// tasks/get while it needs input
"result": { "resultType": "complete", "status": "input_required", "taskId": "t-81",
            "inputRequests": { "confirm": { "method": "elicitation/create", "params": { "message": "Include drafts?" } } } }

// tasks/get when finished
"result": { "resultType": "complete", "status": "completed", "taskId": "t-81",
            "result": { "content": [{ "type": "text", "text": "report ready" }] } }
```

Rules to remember:
- A server **must never** hand a task to a client that did not declare the extension; it returns
  the ordinary result instead.
- Wait `pollIntervalMs` between polls.
- The `taskId` is a handle (chapter 6): check that the caller owns it.

Use tasks when work may outlast a connection or needs to survive a client restart. For work of a
few seconds, progress notifications (chapter 7) are enough.

## 10.2 What changed from 2025-11-25

The full list is in [Key changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog).
The changes that break code:

| Before | Now | Chapter |
|---|---|---|
| `initialize` and `notifications/initialized` | no handshake; version and capabilities in every request's `_meta` | 2 |
| `Mcp-Session-Id` and sessions | no sessions; handles as tool arguments | 2, 6 |
| server-initiated requests (`sampling/createMessage`, `elicitation/create`, `roots/list`) | `input_required` results and retries (MRTR) | 6 |
| HTTP GET stream, `resources/subscribe` | `subscriptions/listen` | 7 |
| resumable SSE with `Last-Event-ID` | no resumption; send a new request | 3 |
| `notifications/cancelled` over HTTP | closing the stream cancels | 3 |
| `ping`, `logging/setLevel` | removed; log level per request in `_meta` | 7 |
| resource not found `-32002` | `-32602` | 5 |
| `tasks/result`, `tasks/list` (experimental core) | Tasks extension with `tasks/get` and `tasks/update` | 10.1 |
| results without `resultType` | every result has `resultType` | 1 |
| optional caching | `ttlMs` and `cacheScope` required on list, read and discover results | 5 |
| no header rules | `Mcp-Method` and `Mcp-Name` required on HTTP | 3 |

## 10.3 One server for old and new clients

**Recorded** (the chapter 1 Python server, with no extra code):

| The client sends | Result |
|---|---|
| a 2026-07-28 request | served |
| a 2025-11-25 `initialize` | served: it answers with `protocolVersion: "2025-11-25"` and the old capabilities |
| a 2025-11-25 `tools/list` with no `initialize` first | rejected: HTTP 400, `-32600` "Bad Request: Missing session ID" |
| a 2026-07-28 request that also sends `Mcp-Session-Id` | served: the stray header is ignored and no session is created |

So the Python SDK can serve both generations during a migration; old clients must still do their
handshake. The stdio rules for telling old from new servers are in
[stdio backward compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio#backward-compatibility),
and the full matrix is in
[Backward Compatibility with Initialization-Based Versions](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning#backward-compatibility-with-initialization-based-versions).

> **SDK versus SDK.** The TypeScript SDK 2.6.0 served the 2025-11-25 `tools/list` without
> `initialize`, as stateless legacy traffic ([docs/DATA.md](../archive/docs/DATA.md)). Python rejected it.
> Test your old clients against the SDK you actually run.

## 10.4 Deprecated features

Deprecated features still work but are scheduled for removal, no sooner than twelve months after
deprecation ([Deprecated features](https://modelcontextprotocol.io/specification/2026-07-28/deprecated)).
Do not build new code on them.

| Deprecated | Use instead |
|---|---|
| [Roots](https://modelcontextprotocol.io/specification/2026-07-28/client/roots) | pass folders or files as tool arguments, resource URIs or server configuration |
| [Sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling) | call your LLM provider's API directly from the server |
| [Logging](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/logging) | stderr on stdio; OpenTelemetry otherwise |
| Dynamic Client Registration | Client ID Metadata Documents (chapter 8) |
| HTTP+SSE transport (2024-11-05) | Streamable HTTP |
| `includeContext: "thisServer"` or `"allServers"` in sampling | omit it, or `"none"` |

## 10.5 Migration checklist

Server:
- [ ] Upgrade to an SDK that implements 2026-07-28 (the recordings used Python `mcp` 2.4.1 and
      TypeScript `@modelcontextprotocol/server` 2.6.0).
- [ ] Remove any per-session state. Move it to handles in a shared store.
- [ ] Replace server-initiated elicitation or sampling with `input_required` and retries; protect
      `requestState`.
- [ ] Set `ttlMs` and `cacheScope` deliberately; check that filtered lists are `private`.
- [ ] Return resource-not-found as `-32602`.
- [ ] On HTTP: check Origin, authenticate every request, and test the header mismatch cases.
- [ ] Log to stderr or OpenTelemetry, not to the protocol.

Client:
- [ ] Send `protocolVersion` and `clientCapabilities` (and `clientInfo`) in every request.
- [ ] Send `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers on HTTP.
- [ ] Handle `-32022` by choosing a supported version.
- [ ] Handle `input_required`: collect answers, retry with a new id and the exact `requestState`.
- [ ] Use `subscriptions/listen` for change notifications.
- [ ] Cancel by closing the stream (HTTP) or `notifications/cancelled` (stdio); retry lost requests
      with a new id.
- [ ] Treat a result without `resultType` from an old server as `"complete"`.

## Check yourself

1. A server needs to ask the client's model to summarise a text in the middle of a tool call. What
   are the two ways, and which does this revision prefer?
2. An old client calls `tools/list` on your migrated Python server and gets 400 "Missing session ID".
   Is the server broken?
3. A report takes ten minutes. Progress notifications or a task?

<details><summary>Answers</summary>

1. Return `input_required` with a `sampling/createMessage` input request (MRTR), or call an LLM
   provider's API from the server directly. Sampling is deprecated, so the revision points to the
   direct API call for new code.
2. No. The old protocol needs `initialize` first, and that old client skipped it. After a proper
   `initialize` the recorded server serves it.
3. A task: ten minutes will outlast timeouts and connections. Progress needs the request to stay
   open throughout.
</details>

## Read next

Continues in: [14.3 Tasks, messages and artifacts](14-agent-protocols.md#143-tasks-messages-and-artifacts), [18.4 Rolling out to an organisation](18-governance-and-rollout.md#184-rolling-out-to-an-organisation).

[Key changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog),
[Versioning and compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning),
[Tasks overview](https://modelcontextprotocol.io/extensions/tasks/overview).
