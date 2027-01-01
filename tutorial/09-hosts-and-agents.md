# 9. Hosts, agents and many servers

You will be able to:
- merge tools from several servers without collisions;
- control whether the model must, may or must not call a tool;
- give each agent only the tools its job needs;
- configure MCP servers in Claude Code without putting secrets in git;
- enforce rules around every tool call with hooks.

Chapters 1 to 8 were mostly about the wire between client and server. This chapter is about the
host side: what the application does with what its servers offer. Much of it cannot be recorded
from an MCP server, because it happens inside a host or a model. Those parts are marked
**simulated** and name the documentation they follow.

## 9.1 Many servers in one host

Tool names are unique per server only. Two servers may both have `search`
([Tool Names](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#tool-names)).

```python
# Host side, after listing every server concurrently
plain = {tool: server for server, tools in lists.items() for tool in tools}
prefixed = {f'{server}.{tool}': server for server, tools in lists.items() for tool in tools}
```

**Recorded:** two servers, `docs` and `tickets`, each answered `tools/list` with a tool named
`search`.

| The host merges by | Tools the model can reach |
|---|---|
| tool name | one: the second server silently replaced the first |
| server and tool name | two: `docs.search` and `tickets.search` |

Keep the map from the prefixed name back to the server and the original tool name, so that a call
to `tickets.search` is sent to the tickets server as `search`. Use a server id you assigned, not
`serverInfo.name`, which the server chooses and which may not be unique. Claude Code names MCP tools
`mcp__<server>__<tool>`, for example `mcp__tickets__search`
([Claude Code and MCP](https://code.claude.com/docs/en/mcp)).

A **gateway** is one MCP endpoint in front of many servers. Because of the headers in chapter 3, it
can route `tools/call` by `Mcp-Name` without parsing the body, and because of chapter 5 it must never
serve a `private` result to another user.

## 9.2 Making the model call a tool: tool_choice

A host passes MCP tools to the model as API tools: `inputSchema` becomes `input_schema`. In the
Claude Messages API, `tool_choice` controls whether a tool must be called
([Forcing tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#forcing-tool-use)):

| `tool_choice` | Meaning |
|---|---|
| `{"type": "auto"}` (default) | the model decides: text, a tool call, or both |
| `{"type": "any"}` | it must call some tool |
| `{"type": "tool", "name": "get_customer"}` | it must call this tool |
| `{"type": "none"}` | it must not call any tool |

Add `"disable_parallel_tool_use": true` to allow at most one call per turn.

**Simulated** from Anthropic's documentation, checked 2027-01-01 (the `tools/list` before it was
recorded). Forcing a tool works on Claude Opus 5 and returns a `tool_use` block. On current models
(Claude Opus 5.6 and 5.5, Claude Sonnet 5.6 and 5.5, Claude Fable 5.1 and 5.2) `any` and `tool` are
rejected:

```json
HTTP 400
{ "type": "error", "error": { "type": "invalid_request_error",
  "message": "tool_choice: type \"tool\" and \"any\" are not supported for this model." } }
```

On those models: use `auto`, say in the prompt which tool to call first, mark the tool
`"strict": true` so its input matches the schema, and check `stop_reason == "tool_use"` before acting.
A description can also state order: "Find a customer by email. Call this before any order or refund
tool." Use `none` for a final turn in which you want only an answer.

## 9.3 Tools for each agent

In a multi-agent system a coordinator hands work to subagents. Each subagent should see only the
tools for its job.

**Simulated** from Anthropic's guidance (no model ran and no message was sent):

| Subagent | Tools it can call | Typical result |
|---|---|---|
| search agent | all 40 tools from 6 servers | picks among similar tools and sometimes picks wrong |
| search agent | only the search tools | works as intended |
| synthesis agent | all 40 tools | does work outside its role, such as searching the web itself |
| synthesis agent | only its own tools | sends every small check back through the coordinator |
| synthesis agent | its tools plus a narrow `verify_fact` | works as intended |

Two lessons: the more similar tools an agent sees, the less reliably it chooses; and a narrow tool
that covers a frequent need beats both "everything" and "nothing". Claude Code also defers MCP tools
and finds them with tool search, so only their names are loaded at the start
([Scale with MCP tool search](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search)).

## 9.4 Connecting servers to Claude Code

Claude Code keeps MCP servers in three **scopes**
([MCP installation scopes](https://code.claude.com/docs/en/mcp#mcp-installation-scopes)):

| Scope | Stored in | Who gets it |
|---|---|---|
| local | `~/.claude.json`, under this project | you, in this project |
| project | `.mcp.json` in the repository | everyone who clones it, after each person approves it |
| user | `~/.claude.json` | you, in every project |

When the same server name is defined in several scopes, local wins over project, and project over
user. An HTTP server entry needs `"type": "http"`.

Secrets belong in environment variables, written as `${VAR}` or `${VAR:-default}`; Claude Code expands
them in `command`, `args`, `env`, `url` and `headers`
([Environment variable expansion in .mcp.json](https://code.claude.com/docs/en/mcp#environment-variable-expansion-in-mcp-json)):

```json
{
  "mcpServers": {
    "tracker": {
      "type": "http",
      "url": "https://tracker.example.com/mcp",
      "headers": { "Authorization": "Bearer ${TRACKER_TOKEN}" }
    }
  }
}
```

**Recorded** server that checks tokens, **simulated** config reading (from the Claude Code docs):

| Configuration | `TRACKER_TOKEN` set | Not set |
|---|---|---|
| project scope, `${TRACKER_TOKEN}` | connected; each teammate approves it | **401**: the header held the literal text `${TRACKER_TOKEN}` |
| project scope, token pasted into `.mcp.json` | connected, but the token is now in git | same |
| user scope, `${TRACKER_TOKEN}` | connected, only for you, in every project | 401 |
| local scope, `${TRACKER_TOKEN}` | connected, only for you, in this project | 401 |

An unset variable is not an error when the config loads. The literal text is sent, the server is the
first to notice, and Claude Code shows a warning in `claude mcp list` and `/mcp`. If a token was ever
committed, rotate it.

## 9.5 Hooks: rules in code, not in the prompt

A rule in the system prompt ("never refund more than 500") is followed most of the time, not always.
A **hook** is code the host runs around every tool call, whatever the model decided
([Claude Code hooks](https://code.claude.com/docs/en/hooks)):

- **PreToolUse** runs before the call. It can deny it, allow it or ask the person, with a reason
  ([PreToolUse decision control](https://code.claude.com/docs/en/hooks#pretooluse-decision-control)).
- **PostToolUse** runs after the call. It receives the tool's response and can add context for the
  model, or replace the output.
- Matchers select MCP tools by name: `mcp__payments__refund`, or a pattern such as `mcp__orders__.*`
  ([Match MCP tools](https://code.claude.com/docs/en/hooks#match-mcp-tools)).

The same hooks in the Claude Agent SDK for Python:

```python
from datetime import datetime, timezone
from claude_agent_sdk import HookMatcher

async def limit_refunds(input_data, tool_use_id, context):
    if input_data["tool_input"].get("amount", 0) > 500:
        return {"hookSpecificOutput": {
            "hookEventName": input_data["hook_event_name"],
            "permissionDecision": "deny",
            "permissionDecisionReason": "Refunds over 500 need a supervisor. Escalate instead."}}
    return {}

async def iso_dates(input_data, tool_use_id, context):
    placed = input_data["tool_response"].get("placed_at")
    if isinstance(placed, int):
        when = datetime.fromtimestamp(placed, timezone.utc).isoformat()
        return {"hookSpecificOutput": {"hookEventName": "PostToolUse",
            "additionalContext": f"placed_at {placed} is {when}"}}
    return {}

hooks = {"PreToolUse": [HookMatcher(matcher="mcp__payments__refund", hooks=[limit_refunds])],
         "PostToolUse": [HookMatcher(matcher="mcp__orders__.*", hooks=[iso_dates])]}
```

**Recorded** MCP calls, **simulated** host running the hooks with the documented input and output
shapes:

| The model asks for | Guard: prompt rule | Guard: hooks |
|---|---|---|
| refund 120 | the refund runs | the refund runs |
| refund 900 | the refund runs (this run shows the time the rule was not followed) | denied before any request reaches the server |
| `lookup_order`, which returns `placed_at: 1767225600` | the model has to guess what the number means | the model also sees `placed_at 1767225600 is 2026-01-01T00:00:00+00:00` |

The PreToolUse hook received:

```json
{ "hook_event_name": "PreToolUse", "tool_name": "mcp__payments__refund",
  "tool_input": { "order_id": "A-1002", "amount": 900 }, "tool_use_id": "toolu_01" }
```

and the host told the model "The call was denied: Refunds over 500 need a supervisor. Escalate
instead." No request was sent to the payments server.

When to use which:
- A hard rule (money, deletion, data leaving the company): a hook, and ideally a check on the server
  too.
- Normalising data from different servers (dates, units, ids): a PostToolUse hook, or fix the server.
- Style and preference: the prompt is fine.

## Check yourself

1. Two servers each expose `create_ticket`. The host builds `{name: server}`. What happens, and
   what should it build?
2. On Claude Opus 5.6 you need the model to call `get_customer` first. What do you do?
3. A synthesis agent keeps running web searches instead of writing. What do you change?
4. A teammate clones the repo and the tracker server fails with 401. `.mcp.json` uses
   `${TRACKER_TOKEN}`. What is the likely cause?
5. A compliance rule says no refund over 500 without a supervisor. Where do you enforce it?

<details><summary>Answers</summary>

1. The second silently replaces the first, so one server's tool is unreachable. Build prefixed
   names mapped to (server, tool).
2. `any` and `tool` are rejected on that model. Use `auto`, tell the model in the prompt (and in the
   description) to call `get_customer` first, set `strict: true`, and check `stop_reason` and the
   tool name before continuing.
3. Remove `web_search` from its tools. If it needs small checks, give it a narrow tool such as
   `verify_fact`.
4. `TRACKER_TOKEN` is not set in their shell, so the literal `${TRACKER_TOKEN}` was sent. `/mcp`
   shows a warning.
5. In a PreToolUse hook that denies it, and in the payments server itself. A prompt rule alone is
   not enough.
</details>

## Read next

Continues in: [13.4 The Agent Client Protocol](13-editor-protocols.md#134-the-agent-client-protocol), [17.1 Gateway and registry](17-running-at-scale.md#171-gateway-and-registry), [18.1 Approval gates by reversibility and stakes](18-governance-and-rollout.md#181-approval-gates-by-reversibility-and-stakes), [18.4 Rolling out to an organisation](18-governance-and-rollout.md#184-rolling-out-to-an-organisation).

[Claude Code and MCP](https://code.claude.com/docs/en/mcp),
[Claude Code hooks](https://code.claude.com/docs/en/hooks),
[Defining tools for Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).
