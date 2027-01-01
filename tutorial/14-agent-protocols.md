# 14. Agent to agent: A2A and AG-UI

You will be able to:
- read an A2A Agent Card and pick the interface to call;
- follow an A2A task through its states, including the ones that wait for a person;
- explain the difference between calling a tool and delegating a task;
- place MCP, A2A, ACP and AG-UI on the edges of one system.

Nothing in this chapter was recorded. Message shapes are quoted from the specifications linked
inline, checked 2027-01-02. Words used below:
- **Remote agent**: an agent run by another team or company, reached over the network, whose
  internals you cannot see.
- **Delegation**: handing over a goal, not a function call. The other side decides the steps.

## 14.1 Why agents need their own protocol

An MCP tool is a function: defined inputs, one result, the caller in control. Some work does not fit
that shape. A travel agent asks a visa agent to "get the visa sorted": it takes days, the visa agent
asks questions, may need the traveller to sign in somewhere, and returns documents. A2A, the
Agent2Agent protocol, was designed for this. Google donated it to the Linux Foundation in June 2025
([Linux Foundation](https://linuxfoundation.org/press/linux-foundation-launches-the-agent2agent-protocol-project-to-enable-secure-intelligent-communication-between-ai-agents)),
and version 1.0.0 is the latest release
([A2A specification](https://a2a-protocol.org/latest/specification/)).

A2A's own summary: "MCP is vertical. It deepens a single agent. A2A is horizontal. It connects
agents across that boundary" ([A2A and MCP](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)).

## 14.2 The Agent Card

A server "MUST make an Agent Card available", conventionally at
`https://{server_domain}/.well-known/agent-card.json`:

```json
{
  "name": "Visa agent",
  "description": "Prepares and files visa applications",
  "version": "2.1.0",
  "supportedInterfaces": [
    {"url": "https://visa.example/a2a/grpc", "protocolBinding": "GRPC", "protocolVersion": "1.0"},
    {"url": "https://visa.example/a2a/jsonrpc", "protocolBinding": "JSONRPC", "protocolVersion": "1.0"}
  ],
  "capabilities": {"streaming": true, "pushNotifications": true},
  "skills": [{"id": "schengen", "name": "Schengen visa", "description": "Files a Schengen short-stay application", "tags": ["visa", "travel"]}],
  "securitySchemes": {"oidc": {"openIdConnectSecurityScheme": {"openIdConnectUrl": "https://id.example/.well-known/openid-configuration"}}},
  "securityRequirements": [{"schemes": {"oidc": {"list": ["openid", "profile"]}}}]
}
```

The shape follows the sample card in section 8.5 of the specification; the values are invented.

"The first entry in `supportedInterfaces` represents the preferred interface." A client walks the
list in order and uses the first binding it supports. The three standard bindings are JSON-RPC 2.0,
gRPC and HTTP+JSON/REST. Cards may be signed (JWS, RFC 7515). Compare MCP: a server describes
itself in `server/discover` after you connect; an Agent Card is read before you connect, like MCP's
Server Cards extension.

## 14.3 Tasks, messages and artifacts

| Object | What it is |
|---|---|
| Message | one turn, `ROLE_USER` or `ROLE_AGENT`, made of parts |
| Part | text, raw bytes, a URL, or structured data, with a media type |
| Task | the unit of work: an `id`, a `contextId` grouping related tasks, a status |
| Artifact | an output of the task, such as a filed application, made of parts |

Operations in 1.0 include `SendMessage`, `SendStreamingMessage`, `GetTask`, `ListTasks`,
`CancelTask` and `SubscribeToTask`; in the REST binding they are paths such as `POST /message:send`
and `GET /tasks/{id}`. Streaming uses Server-Sent Events. For long work a client can register a
webhook instead; push delivery is at least once, so the receiver must handle duplicates.

Task states:

| State | Meaning |
|---|---|
| `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING` | in progress |
| `TASK_STATE_INPUT_REQUIRED` | waiting for the client to answer a question |
| `TASK_STATE_AUTH_REQUIRED` | waiting for the client to obtain authorization |
| `TASK_STATE_COMPLETED`, `TASK_STATE_FAILED`, `TASK_STATE_CANCELED`, `TASK_STATE_REJECTED` | finished; no further change |

MCP readers will recognise the shape: the Tasks extension (lesson 10) and `input_required`
(lesson 6) answer the same needs inside one tool call. The difference is who plans. A tool runs the
caller's plan; a remote agent makes its own.

## 14.4 Security in A2A

A2A "treats agents as standard enterprise applications": production deployments MUST use HTTPS or
TLS, the card's `securitySchemes` says how to authenticate (API key, HTTP auth, OAuth 2.0, OpenID
Connect, mutual TLS), credentials are obtained out of band and sent on every request, and the server
authenticates every request ([A2A specification, section 7](https://a2a-protocol.org/latest/specification/)).
`TASK_STATE_AUTH_REQUIRED` lets an agent ask the client to obtain more authorization mid-task; the
state alone is never proof of authorization.

## 14.5 AG-UI: the edge to the person

AG-UI is "an open, lightweight, event-based protocol that standardizes how AI agents connect to
user-facing applications", born from CopilotKit's work with LangChain and CrewAI
([AG-UI introduction](https://docs.ag-ui.com/introduction)). The client posts a run and receives a
stream of typed events such as `RUN_STARTED`, `TEXT_MESSAGE_CONTENT`, `TOOL_CALL_START` and
`STATE_DELTA` (a JSON Patch). It does not mandate a transport; SSE is the common one.

## 14.6 One system, four edges

A travel company's assistant, drawn as edges:

| Edge | Protocol |
|---|---|
| The web page streaming the assistant's reply and its progress | AG-UI |
| The assistant to its booking database and payment tools | MCP |
| The assistant delegating the visa application to a partner's agent | A2A |
| A developer's editor running a coding agent on the assistant's code | ACP |

Each protocol owns one edge. Picking the wrong one shows up as friction: exposing the partner's visa
process as an MCP tool means a call that blocks for days, or a dozen fine-grained tools the
assistant must sequence itself, when the partner knows the process and you do not.

## Check yourself

1. An Agent Card lists gRPC first and JSON-RPC second. Your client supports only JSON-RPC and REST.
   Which URL does it call?
2. A task is in `TASK_STATE_INPUT_REQUIRED`. Is it finished?
3. Your agent needs a currency conversion rate. A2A or MCP?

<details><summary>Answers</summary>

1. The JSON-RPC one: the first entry the client supports.
2. No. It waits for the client's answer; only completed, failed, canceled and rejected are final.
3. MCP: a function with defined inputs and one result.
</details>

## Read next

[A2A specification](https://a2a-protocol.org/latest/specification/),
[A2A and MCP](https://a2a-protocol.org/latest/topics/a2a-and-mcp/),
[AG-UI](https://docs.ag-ui.com/introduction).
