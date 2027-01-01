# 12. MCP as a general integration protocol

You will be able to:
- call an MCP server from ordinary code, with no model involved;
- explain what a self-describing protocol gives every consumer of a system;
- wrap an existing HTTP API as an MCP server without copying its shape;
- say when MCP is the wrong choice and what to use instead.

Lessons 1 to 11 put a model in the host. Nothing in the protocol needs one. This chapter treats
MCP as what it is on the wire: JSON-RPC 2.0 requests, discovery and typed results, usable by any
program. Words used below:
- **Integration protocol**: an agreed way for two programs to find and call each other's
  capabilities, such as REST with OpenAPI, gRPC or LSP.
- **Consumer**: any program that calls a server: an agent, an IDE, a script, a CI job, another
  service.

## 12.1 A protocol, not an AI feature

The specification says MCP "does not dictate how AI applications use LLMs or manage the provided
context" ([Architecture overview](https://modelcontextprotocol.io/docs/learn/architecture)). It
takes its inspiration from the Language Server Protocol, which standardised how editors talk to
language tools ([Specification overview](https://modelcontextprotocol.io/specification/2026-07-28)).
The design principles are about servers, not models: easy to build, composable, isolated from each
other, and extended step by step
([Design principles](https://modelcontextprotocol.io/specification/2026-07-28/architecture#design-principles)).

Three facts from earlier lessons make MCP useful outside agents:

| Property | Lesson | Why a plain program cares |
|---|---|---|
| Stateless requests with `_meta` | 2 | any request can go to any replica behind a load balancer |
| `server/discover` and `tools/list` | 2, 4 | a consumer learns what exists at run time, with schemas |
| Two kinds of error, with data | 4 | a caller can tell "fix your input" from "retry later" |

The 2026-07-28 release describes the stateless change as letting servers run "as ordinary HTTP
services" behind standard load balancers
([AAIF, 2026-07-28](https://aaif.io/blog/mcp-graduates-to-enterprise-infrastructure-stateless-architecture-formal-governance-and-security)).

## 12.2 Calling a server from plain code

**Recorded.** Every exchange in this workshop was made by a script with no model: the record
scripts call the real Python and TypeScript SDKs directly. Here is one request they sent, from the
`primitives` recording:

```
mcp-protocol-version: 2026-07-28
mcp-method: tools/call
mcp-name: count_stock

{"jsonrpc": "2.0", "id": 1, "method": "tools/call",
 "params": {"name": "count_stock", "arguments": {"item": "apple"},
            "_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28",
                      "io.modelcontextprotocol/clientCapabilities": {}}}}
```

A nightly job can do the same. With the Python SDK's client, a script lists tools and calls one:

```python
# A cron job, not an agent: the same server the assistant uses (mcp 2.4.1)
# A sketch: it assumes count_stock declares an outputSchema with a count field
from mcp import Client

async with Client("https://stock.internal/mcp") as c:
    tools = await c.list_tools()
    low = await c.call_tool("count_stock", {"item": "apple"})
    if low.structured_content["count"] < 10:
        reorder("apple")
```

The call is deterministic: the program, not a model, decides what to call. Use `structuredContent`
with an `outputSchema` (lesson 4.2), so code reads fields instead of parsing text.

## 12.3 One adapter, many consumers

Without a shared protocol, each consumer gets its own integration: a plugin for the IDE, a client
library for the service, a connector for the chat assistant. With MCP, a team wraps the system once
and every consumer uses that server:

| Consumer | How it uses the same server |
|---|---|
| An agent | the model picks tools by their descriptions (lesson 4.3) |
| An IDE or editor | through an agent it hosts, over the Agent Client Protocol (lesson 13) |
| A CI job or cron script | calls fixed tools with fixed arguments (12.2) |
| Another service | reads resources and subscribes to changes (lessons 5, 7) |
| A user interface | the MCP Apps extension renders a server-provided UI (12.5) |

What every consumer gets for free is the description travelling with the capability: names,
JSON Schema 2020-12 input and output schemas, annotations and error shapes. This is what
"self-describing" means: a new consumer needs no separate documentation to call the server
correctly.

## 12.4 Wrapping an existing API

Most MCP servers in a company sit in front of an API that already exists. Two rules keep the
wrapper useful:

1. **Design tools around jobs, not endpoints.** A REST API with 60 operations should not become 60
   tools. Anthropic's guidance is to build a few thoughtful tools for high-value workflows, and to
   consolidate, for example `schedule_event` instead of `list_users`, `list_events` and
   `create_event` ([Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)).
   Plain-code consumers gain too: fewer calls and fewer ways to get the order wrong.
2. **Match the primitive to the use.** Read-only data a client loads, such as a price list, is a
   resource (lesson 5). Actions are tools. Reusable instructions are prompts.

A first draft can be generated from an OpenAPI document, then trimmed by hand. Each operation
carries the pieces a tool needs: `operationId` (unique per operation), a summary, parameters and a
request body described with JSON Schema
([OpenAPI 3.2.1](https://spec.openapis.org/oas/latest.html)):

| OpenAPI | MCP tool |
|---|---|
| `operationId` | `name` |
| `summary` or `description` | `description`, rewritten for the reader |
| `parameters` and `requestBody` schema | one `inputSchema` object |
| response schema | `outputSchema` |
| `GET` with no side effects | often a resource, or `readOnlyHint: true` |

## 12.5 Extensions that help plain integrations

Extensions are opt-in and named `{vendor-prefix}/{extension-name}`; a client declares them in
`_meta` and a server in `server/discover`
([Extensions overview](https://modelcontextprotocol.io/extensions/overview)). Several matter
outside agents:

| Extension | Stage | What it gives an integration |
|---|---|---|
| Tasks (`io.modelcontextprotocol/tasks`) | Beta | durable handles for long jobs (lesson 10) |
| OAuth Client Credentials | Stable | a service authenticates with no user present (lesson 16) |
| Events | Beta | subscribe to upstream events by polling, push or webhook |
| Server Cards | Beta | read a server's metadata before connecting |
| MCP Apps | Stable | a server ships an interactive UI, such as a form or chart |

Stages are from the extensions page, checked 2027-01-02.

## 12.6 When MCP is the wrong tool

MCP is a control-plane protocol: discover, describe, call. It is not built for everything.

| Need | Better fit | Why |
|---|---|---|
| Moving gigabytes of rows between systems | a data pipeline, object storage, streaming | tool results go through JSON messages |
| Thousands of calls a second between your own services | gRPC or plain HTTP | no discovery needed, tighter contracts (lesson 15) |
| A public API for third-party developers | REST with OpenAPI | the tooling, caching and gateways already exist |
| Fan-out of business events to many subscribers | a message broker with CloudEvents | delivery guarantees and replay (lesson 15) |
| One agent delegating a whole job to another agent | A2A | tasks between agents, not tools (lesson 14) |

The Claude Certified Architect Professional blueprint names this judgement: "Evaluating MCP,
direct API/CLI, and agent-to-agent handoff against scenario constraints on latency, security, and
statefulness" ([CCAR-P exam guide v1.1](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf),
Domain 3, Connection Mechanism Selection).

## Check yourself

1. Which part of MCP needs a language model?
2. A billing API has 45 REST operations. Why not generate 45 tools?
3. Two services exchange 5,000 price updates a second. MCP or gRPC?

<details><summary>Answers</summary>

1. None. The host may use one; the protocol only defines messages between client and server.
2. Consumers, models especially, choose worse among many overlapping tools, and each call is a
   chance to get the order wrong. Group operations into a few tools around jobs.
3. gRPC or plain HTTP: fixed contract, high volume, no run-time discovery needed.
</details>

## Read next

[Architecture overview](https://modelcontextprotocol.io/docs/learn/architecture),
[Extensions overview](https://modelcontextprotocol.io/extensions/overview),
[Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents).
