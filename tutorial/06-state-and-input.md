# 6. State without sessions

You will be able to:
- carry state across calls with handles, and make it work on many server instances;
- ask the person for a confirmation or a missing value in the middle of a call;
- protect the state that travels through the client.

Chapter 2 removed the session. This chapter covers the two patterns that replace it: handles for
state that lives on the server, and multi round-trip requests for input the server needs now.

## 6.1 State as handles

A **handle** is an id the server creates and returns from one tool; later calls pass it back as an
ordinary argument. The protocol does not know it is special
([Stateful Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#stateful-tools)).

```python
import uuid
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

def build(baskets):
    mcp = MCPServer("basket")

    @mcp.tool(description="Start a basket")
    def create_basket() -> str:
        basket_id = uuid.uuid4().hex[:8]
        baskets[basket_id] = []
        return basket_id

    @mcp.tool(description="Add to a basket")
    def add_item(basket_id: str, item: str) -> list[str]:
        if basket_id not in baskets:
            raise ToolError("Unknown basket_id. Call create_basket first.")
        baskets[basket_id].append(item)
        return baskets[basket_id]

    return mcp
```

`baskets` is passed in so the recording could run one or two server instances with separate or
shared storage.

**Recorded:**

| Situation | Second call `add_item` |
|---|---|
| Add to the basket just created (`531ba212`) | works: `["pear"]` |
| Add to an invented id | `isError`: "Unknown basket_id. Call create_basket first." |
| The second call reaches another instance with its own memory | `isError`: the same message, although the id is real |
| Another instance that shares the store | works |

The third row is the production bug: it passes every test on one process and fails behind a load
balancer. Keep handle state in a shared store (a database, Redis), never in process memory.

Design rules from the spec:
- **Authorization.** A handle is a name, not a permission. Check on every call that the caller may
  use it. On a server without authentication the handle is effectively a password: make it long and
  random (a UUIDv4, not the 8 characters above) and give it a lifetime.
- **Opacity.** Do not encode meaning in it (`user42-basket3`); opaque ids invite guessing.
- **Lifetime.** Say it in the creating tool's description ("baskets expire after 24 hours of
  inactivity") so the model knows.
- **Expiry.** An unknown or expired handle returns a tool error that says so, so the model can create
  a new one. The message above does exactly this.

## 6.2 Asking for input: multi round-trip requests

Sometimes a call cannot finish without something from the person: a confirmation, a missing value.
Earlier revisions let the server send a request back to the client in the middle of a call. This
revision replaces that with **multi round-trip requests** (MRTR)
([MRTR](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr)):

1. The client calls the tool.
2. The server answers with `resultType: "input_required"`, a map of `inputRequests`, and optionally
   an opaque `requestState`. **The first request is now over.**
3. The client gets the answers, for example by showing a form (an *elicitation*).
4. The client sends the **same request again, with a new id**, plus `inputResponses` and the exact
   `requestState`.
5. The server, possibly a different instance, finishes and returns a complete result.

Input requests can be `elicitation/create` (ask the person), `sampling/createMessage` (ask the
client's model) or `roots/list`. Only `tools/call`, `resources/read` and `prompts/get` may answer
with `input_required` ([Supported Requests](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr#supported-requests)).

```python
from typing import Annotated
from pydantic import BaseModel
from mcp.server import MCPServer
from mcp.server.mcpserver import Elicit, Resolve

mcp = MCPServer("files")
files = {"a.txt"}

class Confirm(BaseModel):
    ok: bool

def ask(name: str) -> Elicit[Confirm]:
    return Elicit(f"Delete {name}?", Confirm)

@mcp.tool(description="Delete a file")
def erase(name: str, answer: Annotated[Confirm, Resolve(ask)]) -> str:
    if not answer.ok:
        return "kept"
    files.discard(name)
    return "deleted"
```

```js
import { McpServer, inputRequired, acceptedContent } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';

export function createServer(files) {
  const server = new McpServer({ name: 'files', version: '1.0.0' });
  server.registerTool('erase',
    { description: 'Delete a file', inputSchema: z.object({ name: z.string() }) },
    async ({ name }, ctx) => {
      const answer = acceptedContent(ctx.mcpReq.inputResponses, 'ask');
      if (!answer) return inputRequired({ inputRequests: {
        ask: inputRequired.elicit({ message: `Delete ${name}?`,
          requestedSchema: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } } }) } });
      if (!answer.ok) return ({ content: [{ type: 'text', text: 'kept' }] });
      files.delete(name);
      return ({ content: [{ type: 'text', text: 'deleted' }] });
    });
  return server;
}
```

In Python the SDK writes the round trip for you: `Resolve(ask)` means "if there is no answer yet,
return `input_required` with this question". In TypeScript you write the branch yourself.

**Recorded** (Python). The first call and its reply; note the client declares that it can show forms:

```jsonc
// request id 1
"params": {
  "name": "erase", "arguments": { "name": "a.txt" },
  "_meta": { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
             "io.modelcontextprotocol/clientCapabilities": { "elicitation": { "form": {} } } }
}
// reply
"result": {
  "inputRequests": {
    "builtins:ask": {
      "method": "elicitation/create",
      "params": { "message": "Delete a.txt?", "mode": "form",
        "requestedSchema": { "type": "object", "required": ["ok"],
                             "properties": { "ok": { "title": "Ok", "type": "boolean" } } } }
    }
  },
  "requestState": "v1.fv9gNUlAEcT5RPrbg33IkD7HV6WjdHQv_Nsya...",   // shortened
  "resultType": "input_required"
}
```

The retry: a **new id**, the same arguments, the answer under the same key, and `requestState`
copied exactly:

```jsonc
// request id 2
"params": {
  "name": "erase", "arguments": { "name": "a.txt" },
  "inputResponses": { "builtins:ask": { "action": "accept", "content": { "ok": true } } },
  "requestState": "v1.fv9gNUlAEcT5RPrbg33IkD7HV6WjdHQv_Nsya...",
  "_meta": { /* as before */ }
}
// reply: content "deleted", resultType "complete"
```

**Recorded** outcomes for each thing the person can do:

| The person | `inputResponses` sent | Result |
|---|---|---|
| accepts and ticks ok | `{"action": "accept", "content": {"ok": true}}` | `deleted` |
| accepts with ok unticked | `{"action": "accept", "content": {"ok": false}}` | `kept` |
| declines | `{"action": "decline"}` | `isError`: "... could not resolve: elicitation was decline" |
| closes the dialog | `{"action": "cancel"}` | `isError`: "... elicitation was cancel" |
| client cannot show forms (capabilities `{}`) | none: the first call is refused | HTTP 400, `-32021` |

The last row is `MissingRequiredClientCapability`:

```json
{ "jsonrpc": "2.0", "id": 1, "error": {
    "code": -32021,
    "message": "Client did not declare the form elicitation capability required by resolver 'builtins:ask'",
    "data": { "requiredCapabilities": { "elicitation": { "form": {} } } } } }
```

A server **MUST NOT** send input requests the client did not declare support for, and **MUST NOT**
assume the client will ever retry. Nothing may happen on the first request that depends on the
answer.

> **SDK versus SDK.** The key of the input request is chosen by the server. Python names it
> `builtins:ask`; the TypeScript code above names it `ask`. Clients must copy keys, never guess them.

## 6.3 Protecting requestState

`requestState` lets a server remember what it was doing without storing anything: it puts the state
in the reply and the client brings it back. But it passes through the client, so the spec says
([Server Requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr#server-requirements-basic-workflow)):

- treat it as **attacker-controlled input**;
- if it affects authorization, data access or business logic, protect its integrity (HMAC or AEAD,
  that is a keyed signature or authenticated encryption) and reject state that fails the check;
- inside the protected payload include the caller's identity, a short expiry and an identifier for
  the original request (method and a digest of its key arguments), and check all three;
- these checks do **not** make it single-use. If it must be used at most once (a payment, a
  redemption), record its use on the server.

```python
from mcp.server.mcpserver import RequestStateSecurity

mcp = MCPServer("files", request_state_security=RequestStateSecurity(keys=["k" * 32]))
```

```js
import { createRequestStateCodec } from '@modelcontextprotocol/server';

const codec = createRequestStateCodec({ key: 'k'.repeat(32) });
const server = new McpServer({ name: 'files', version: '1.0.0' }, { requestState: { verify: codec.verify } });
// in the tool: requestState: await codec.mint({ name }, ctx)
// on retry:    if (ctx.mcpReq.requestState().name !== name) return { isError: true, ... }
```

(`"k" * 32` is a placeholder key. Load a real one from a secret store.)

**Recorded** (Python, with the keyed server above):

| Retry | Result |
|---|---|
| An honest retry | accepted |
| The same retry sent twice | **accepted both times** |
| `requestState` edited | rejected: `-32602` "Invalid or expired requestState" |
| Retry with a different file name | rejected, same error |
| Retry after it expired | rejected, same error |
| Retry reaches a second instance with its own key | rejected, same error |
| Second instance with a shared key | accepted |

What this teaches:
- The Python SDK seals and checks `requestState` for you, and binds it to the request's arguments.
- Without a configured key, each Python process uses its own key, so a retry that reaches another
  instance fails. Behind a load balancer, configure the same keys on every instance.
- Replay is accepted. Single use is your job.

> **SDK versus spec.** The TypeScript SDK 2.6.0 does not verify `requestState` unless you configure
> `requestState.verify`, and the `acceptedContent` pattern in 6.2 uses no `requestState` at all, so
> any instance accepts the retry ([docs/DATA.md](../archive/docs/DATA.md)). That is allowed only while
> tampering can do nothing worse than make the request fail. For a destructive action, configure the
> codec and compare the state with the arguments, as above.

## Check yourself

1. A shopping server works on a laptop but loses baskets in production. What is the first thing you
   check?
2. After `input_required`, a client retries with the same JSON-RPC id. What is wrong?
3. A "transfer funds" tool asks the person to confirm, then completes on retry. An attacker captures
   a valid retry and sends it again an hour later, then again at once. Which of the two does an
   expiry check stop, and what stops the other?
4. Why does the Python server answer HTTP 400 instead of sending a form to a client with empty
   capabilities?

<details><summary>Answers</summary>

1. Whether handle state is kept in process memory. Each instance has its own; use a shared store.
2. The retry is a new, independent request and **MUST** have a different id.
3. The expiry stops the replay an hour later. The immediate replay is still within the expiry and
   passes integrity checks (recorded: "accepted both times"), so the server must record that the
   state was used, for example with a nonce stored in the database.
4. The client did not declare `elicitation`, and a server must not send input requests the client
   cannot handle. It returns `-32021` listing the capability it needs.
</details>

## Read next in the spec

Continues in: [17.2 Retries, idempotency and backoff](17-running-at-scale.md#172-retries-idempotency-and-backoff), [14.3 Tasks, messages and artifacts](14-agent-protocols.md#143-tasks-messages-and-artifacts).

[Multi Round-Trip Requests](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr),
[Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation),
[Stateful Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#stateful-tools).
