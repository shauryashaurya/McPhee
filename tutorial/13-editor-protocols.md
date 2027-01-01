# 13. Editor protocols: LSP and the Agent Client Protocol

You will be able to:
- read an LSP message off the wire and frame one correctly;
- compare LSP's session lifecycle with MCP's stateless requests;
- explain how an editor runs a coding agent over the Agent Client Protocol and hands it MCP
  servers;
- decide which of the three protocols an editor feature needs.

Nothing in this chapter was recorded. Message shapes are quoted from the specifications linked
inline, checked 2027-01-02. Words used below:
- **Language server**: a program that knows one language (completions, errors, go to definition)
  and serves any editor.
- **Coding agent**: a program that edits code on a person's behalf, such as Claude Code, run by an
  editor.

## 13.1 The Language Server Protocol

Before LSP, every editor needed its own plugin for every language. LSP put one protocol between
them, so a language team writes one server and every editor uses it. MCP took its inspiration from
it ([MCP specification](https://modelcontextprotocol.io/specification/2026-07-28)).

The current version is 3.18, with 3.19 upcoming
([LSP home](https://microsoft.github.io/language-server-protocol/)). The details below are from the
3.17 specification, which 3.18 extends
([LSP 3.17](https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/)).

| | LSP | MCP 2026-07-28 |
|---|---|---|
| Message format | JSON-RPC 2.0 | JSON-RPC 2.0 |
| Framing on stdio | `Content-Length` header, blank line, body | one JSON message per line |
| Start | `initialize` request, then `initialized` notification | none: `_meta` on every request |
| State | a long session: open documents live in the server | stateless; state lives in handles |
| Capabilities | exchanged once, in `initialize` | sent on every request |
| Who calls whom | both ways: the server pushes diagnostics | client to server; input via `input_required` |

## 13.2 Framing: bytes, not characters

An LSP message is a header part and a content part, separated by `\r\n\r\n`. `Content-Length` is
required and counts bytes of the UTF-8 content, not characters:

```
Content-Length: 44\r\n
\r\n
{"jsonrpc":"2.0","id":2,"method":"shutdown"}
```

A reader takes the number, reads exactly that many bytes, then expects the next header. A writer
that counts characters breaks on the first non-ASCII character. A `window/logMessage` notification
whose message is "caf" followed by an e with an acute accent is 83 characters but 84 bytes, so a
writer that sends `Content-Length: 83` makes the reader cut the message one byte short, and every
later message is misread. MCP's
stdio transport avoids the header by forbidding newlines inside a message (lesson 3).

## 13.3 A session in LSP

A typical exchange, with the direction of each message:

| Message | Kind | Direction |
|---|---|---|
| `initialize` | request | editor to server: capabilities both ways |
| `initialized` | notification | editor to server |
| `textDocument/didOpen` | notification | editor to server: the full text |
| `textDocument/didChange` | notification | editor to server: edits |
| `textDocument/hover` | request | editor to server |
| `textDocument/publishDiagnostics` | notification | server to editor: errors found |
| `$/cancelRequest` | notification | either side |
| `shutdown`, then `exit` | request, notification | editor to server |

Because the server holds every open document, a restart loses them and the editor must open them
again. MCP 2026-07-28 chose the opposite trade-off: nothing survives between requests except what a
handle names (lesson 6).

## 13.4 The Agent Client Protocol

The Agent Client Protocol (ACP) "standardizes communication between code editors/IDEs and coding
agents", modelled on LSP ([ACP introduction](https://agentclientprotocol.com/overview/introduction)).
Zed published it in August 2025. Local agents run as subprocesses of the editor and speak JSON-RPC
over stdio; remote agents over HTTP or WebSocket are a work in progress.

A prompt turn ([ACP protocol overview](https://agentclientprotocol.com/protocol/overview)):

1. `initialize`, then `authenticate` if the agent needs it.
2. `session/new`, with the working directory and the MCP servers the agent may use.
3. `session/prompt` with the person's message.
4. The agent streams `session/update` notifications: message chunks, tool calls, plans.
5. Before a risky action the agent asks the editor: `session/request_permission`.
6. It may read and write files through the editor: `fs/read_text_file`, `fs/write_text_file`.
7. The turn ends when the `session/prompt` response arrives with a stop reason, or
   `session/cancel` interrupts it.

ACP and MCP meet in step 2. The editor passes `mcpServers` in `session/new`: stdio servers (which
every agent must support), and HTTP servers if the agent declares `mcpCapabilities.http`
([Session setup](https://agentclientprotocol.com/protocol/v1/session-setup)). ACP "re-uses the
JSON representations used in MCP where possible", adding types such as diffs.

## 13.5 Which protocol does an editor feature need?

| Feature | Protocol | Because |
|---|---|---|
| Red squiggles under a type error | LSP | a language server reports diagnostics |
| A chat panel that runs Claude Code on the open project | ACP | the editor hosts a coding agent |
| That agent querying the team's issue tracker | MCP | agent to tool |
| The agent asking before it runs `rm` | ACP `session/request_permission` | the editor owns the person's consent |

The three stack rather than compete: the editor speaks ACP to the agent, the agent speaks MCP to its
tools, and the editor keeps speaking LSP to language servers.

## Check yourself

1. An LSP writer sets `Content-Length` to `body.length` in JavaScript. When does it break?
2. An LSP server crashes and restarts. What must the editor do that an MCP client never has to?
3. Where does an ACP editor tell the agent which MCP servers it may use?

<details><summary>Answers</summary>

1. On the first message with a non-ASCII character: `length` counts UTF-16 code units, the header
   counts UTF-8 bytes.
2. Send `initialize` again and reopen every document with `didOpen`. An MCP client just sends the
   next request.
3. In `mcpServers`, in the `session/new` request.
</details>

## Read next

[LSP specification](https://microsoft.github.io/language-server-protocol/),
[Agent Client Protocol](https://agentclientprotocol.com/overview/introduction).
