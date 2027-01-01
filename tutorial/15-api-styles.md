# 15. API styles: REST, gRPC, GraphQL and events

You will be able to:
- describe what OpenAPI, gRPC, GraphQL, AsyncAPI and CloudEvents each standardise;
- write a CloudEvent with the attributes the specification requires;
- choose between MCP, a direct API, an event stream and agent delegation for a given connection.

Nothing in this chapter was recorded. Facts are quoted from the specifications linked inline,
checked 2027-01-02. Words used below:
- **Contract**: the machine-readable description of an interface that both sides agree on, such
  as an OpenAPI document or a `.proto` file.
- **Request/response** versus **event-driven**: in the first, a caller asks and waits; in the second,
  a producer announces that something happened and does not know who listens.

## 15.1 REST and OpenAPI

REST APIs expose resources at URLs and use HTTP methods on them. OpenAPI describes such an API:
`paths` with their operations, each operation's `operationId`, `parameters` and `requestBody`, and
reusable `components/schemas`. The latest version is 3.2.1 (10 September 2026), and its Schema
Object uses JSON Schema Draft 2020-12, the same dialect as MCP's tool schemas
([OpenAPI 3.2.1](https://spec.openapis.org/oas/latest.html)).

| | OpenAPI | MCP |
|---|---|---|
| Describes | many endpoints, for developers | a few capabilities, for programs and models |
| Discovery | read the document, usually at build time | `tools/list` at run time |
| Errors | HTTP status codes, free-form bodies | protocol errors and `isError` results (lesson 4) |
| Caching | HTTP caching | `ttlMs` and `cacheScope` (lesson 5) |

OpenAPI is the right contract for a public API; an MCP server is often a thin layer on top of it
(lesson 12.4).

## 15.2 gRPC

gRPC defines services in Protocol Buffers by default, and generates client and server code from
them. It has four kinds of call: unary, server streaming, client streaming and bidirectional
streaming. Clients set deadlines; a call that runs past one ends with `DEADLINE_EXCEEDED`
([gRPC core concepts](https://grpc.io/docs/what-is-grpc/core-concepts/)).

Use it between your own services when the contract is fixed and throughput matters. A2A offers a
gRPC binding for the same reason (lesson 14).

## 15.3 GraphQL

GraphQL lets the client ask for exactly the fields it needs from a typed schema. It models three
operations: "query - a read-only fetch", "mutation - a write followed by a fetch", and "subscription
- a long-lived request that fetches data in response to a sequence of events over time". The latest
edition is September 2026 ([GraphQL specification](https://spec.graphql.org/)).

An MCP tool wrapping a GraphQL API should fix the query and expose only its variables. Letting a
model write arbitrary queries gives it the whole schema to explore, with the cost and data-exposure
risks that brings.

## 15.4 Events: webhooks, AsyncAPI and CloudEvents

A **webhook** is an HTTP POST your system sends to a URL someone registered. A2A push notifications
(lesson 14) and MCP's Events extension (lesson 12.5) both offer one.

**AsyncAPI** is to message-driven APIs what OpenAPI is to REST: an AsyncAPI document lists
`channels`, the `messages` sent on them, and `operations` whose `action` is `send` or `receive`. The
latest version is 3.1.0 ([AsyncAPI](https://www.asyncapi.com/docs/reference/specification/latest)).

**CloudEvents** standardises the envelope of one event so that any broker or consumer can route it.
The current release is 1.0.2, and it requires four attributes
([CloudEvents 1.0.2](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md)):

| Attribute | Meaning |
|---|---|
| `id` | identifies the event; `source` plus `id` is unique |
| `source` | the context in which it happened, a URI reference |
| `specversion` | `"1.0"` for this version (the document is 1.0.2, the value is 1.0) |
| `type` | what happened; SHOULD be prefixed with a reverse-DNS name |

```json
{"specversion": "1.0", "id": "evt-7731", "source": "/warehouse/berlin",
 "type": "com.example.stock.low", "data": {"item": "apple", "count": 4}}
```

## 15.5 Choosing a connection

The CCAR-P blueprint asks architects to evaluate "MCP, direct API/CLI, and agent-to-agent handoff
against scenario constraints on latency, security, and statefulness"
([CCAR-P exam guide v1.1](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf),
Domain 3). A working rule:

| If the connection... | Use |
|---|---|
| is discovered and called by an agent or many kinds of consumer | MCP |
| is a fixed, high-volume call between services you own | gRPC or REST directly |
| is a public API for developers | REST with OpenAPI |
| announces facts to whoever listens | events: a broker, CloudEvents, AsyncAPI |
| hands a whole goal to an agent someone else runs | A2A |
| is an editor hosting a coding agent | ACP |
| streams an agent's work to a user interface | AG-UI |

A direct CLI call also counts: an agent with a shell can run `gh` or `kubectl`, which needs no
server at all but gives the agent whatever that command can do. That trade-off, convenience against
least privilege, is lesson 16's subject.

## Check yourself

1. A CloudEvent has `type`, `source` and `id`. Is it valid?
2. Why wrap a GraphQL API in a fixed-query tool rather than a `run_query` tool?
3. Price ticks flow at 5,000 a second to three internal services and one agent. What carries the
   ticks, and what does the agent call?

<details><summary>Answers</summary>

1. No: `specversion` is also required.
2. A fixed query limits what data can be read and what a call can cost; `run_query` exposes the
   whole schema.
3. A stream or broker carries the ticks to the services; the agent calls an MCP tool that returns
   the latest price or a summary.
</details>

## Read next

[OpenAPI](https://spec.openapis.org/oas/latest.html),
[gRPC concepts](https://grpc.io/docs/what-is-grpc/core-concepts/),
[GraphQL](https://spec.graphql.org/),
[AsyncAPI](https://www.asyncapi.com/docs/reference/specification/latest),
[CloudEvents](https://github.com/cloudevents/spec).
