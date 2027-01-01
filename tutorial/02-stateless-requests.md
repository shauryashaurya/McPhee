# 2. Every request stands alone

You will be able to:
- build a valid request envelope without a handshake;
- explain each rejection a server gives before your code runs;
- use `server/discover` and version negotiation correctly.

## 2.1 No handshake, no session

Before 2026-07-28, a client opened a session with `initialize` and `notifications/initialized`, and
the server remembered the version and capabilities for that session. This revision removed both
([Key changes, items 1 and 2](https://modelcontextprotocol.io/specification/2026-07-28/changelog#major-changes)).
The rule now is in [Statelessness](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#statelessness):

> Servers **MUST NOT** rely on prior requests over the same connection to establish context (e.g.,
> capabilities, protocol version, client identity). Every request supplies this metadata in its
> `_meta` field.

So every request carries, in `params._meta`
([`_meta`](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#_meta)):

| Key | Required | Meaning |
|---|---|---|
| `io.modelcontextprotocol/protocolVersion` | yes | The protocol revision this request uses, such as `"2026-07-28"` |
| `io.modelcontextprotocol/clientCapabilities` | yes | What this client can do for *this* request, such as show forms (`elicitation`). `{}` means nothing extra |
| `io.modelcontextprotocol/clientInfo` | no, but clients **SHOULD** send it | Client name and version, for logs and display only |
| `io.modelcontextprotocol/logLevel` | no | Ask for log notifications at this level for this request |
| `progressToken` | no | Ask for progress notifications (chapter 7) |

Results carry `io.modelcontextprotocol/serverInfo` in their own `_meta`. Both `clientInfo` and
`serverInfo` are self-reported: never base a security decision on them.

Why it matters: a stateless server can run as many identical instances behind a load balancer, and
any instance can answer any request. Chapter 6 shows what you must do instead when you need state.

## 2.2 What the server checks before your code runs

**Recorded** (Python server). The same `tools/list` sent with one thing changed each time.

| Request | HTTP | JSON-RPC error |
|---|---|---|
| version `2026-07-28` in header and body, capabilities present | 200 | none: served |
| same, without `clientInfo` | 200 | none: `clientInfo` is optional |
| `clientCapabilities` left out | 400 | `-32602` "params._meta is missing the required envelope key(s): io.modelcontextprotocol/clientCapabilities" |
| version `1999-01-01` in header and body | 400 | `-32022` Unsupported protocol version |
| header says `2026-07-28`, body says `2025-11-25` | 400 | `-32020` "mcp-protocol-version header does not match the request envelope's protocol version" |

The unsupported-version reply tells the client what to use instead:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32022,
    "message": "Unsupported protocol version",
    "data": { "supported": ["2026-07-28"], "requested": "1999-01-01" }
  }
}
```

These match the spec: a missing required field is `-32602` with HTTP 400
([`_meta`](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#_meta)); an unknown
version is `UnsupportedProtocolVersion` (`-32022`) with HTTP 400
([Protocol Version Header](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http#protocol-version-header));
a header that disagrees with the body is `HeaderMismatch` (`-32020`).

The third MCP code, `MissingRequiredClientCapability` (`-32021`), appears when a request needs a
capability the client did not declare. You will see it recorded in section 6.2.

## 2.3 server/discover

[`server/discover`](https://modelcontextprotocol.io/specification/2026-07-28/server/discover) returns
what the server supports. Servers **MUST** implement it; clients **MAY** call it. It replaces the
information that `initialize` used to return.

**Recorded** (Python server):

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "cacheScope": "private",
    "capabilities": {
      "prompts":   { "listChanged": true },
      "resources": { "listChanged": true, "subscribe": true },
      "tools":     { "listChanged": true }
    },
    "resultType": "complete",
    "supportedVersions": ["2026-07-28"],
    "ttlMs": 0,
    "_meta": { "io.modelcontextprotocol/serverInfo": { "name": "shop", "version": "" } }
  }
}
```

Read it field by field:
- `supportedVersions`: pick one of these for later requests.
- `capabilities`: which primitives exist, and whether the server can notify you when a list changes
  (`listChanged`, chapter 7).
- `ttlMs` and `cacheScope`: how long you may reuse this answer and who may share it (chapter 5).
  `ttlMs: 0` means "stale at once".
- The spec example also has `instructions`, optional guidance for the model on how to use the server.

When to call it: to show a server's identity and capabilities in one request, and on stdio as a
probe to tell a modern server from a legacy one
([stdio backward compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio#backward-compatibility)).
You do not need it before every call: a client may send any request directly and handle `-32022`.

## 2.4 Version negotiation in one loop

From [Protocol Version Negotiation](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning#protocol-version-negotiation):

1. Send the request with the newest version you support.
2. If the reply is `-32022`, read `error.data.supported`, pick the newest version you both support,
   and send the request again with a new id.
3. If there is no common version, tell the person. Do not guess.

```python
# Client-side sketch, not recorded. send() posts one request with a fresh id and returns the reply.
# mine lists the versions this client supports, newest first.
def call(method, params, mine):
    version = mine[0]
    while True:
        reply = send(method, params, version)
        err = reply.get("error")
        if not err or err["code"] != -32022:
            return reply
        common = [v for v in mine if v in err["data"]["supported"]]
        if not common or common[0] == version:
            raise RuntimeError("No protocol version in common with the server")
        version = common[0]
```

> **SDK versus spec.** The spec says clients **SHOULD** send `clientInfo` on every request. The
> recorded requests from the Python client in [record/studio.py](../archive/record/studio.py) do not; the
> server accepts them, as the spec allows. Send `clientInfo` in your own clients: it is how server
> operators tell callers apart in logs.

## Check yourself

1. A request reaches a second server instance that has never seen this client. What must the
   request contain for the instance to serve it?
2. Your logs show HTTP 400 with `-32020` after a proxy was added. What is the first thing you check?
3. A client sends `"io.modelcontextprotocol/clientCapabilities": {}`. Can the server ask it to show
   a form? (Look ahead to section 6.2 if unsure.)
4. Is it a bug if a client never calls `server/discover`?

<details><summary>Answers</summary>

1. The protocol version and client capabilities in `params._meta`, plus on HTTP the headers from
   chapter 3. Nothing else is needed; no earlier request matters.
2. Whether the proxy rewrites the `MCP-Protocol-Version` header or the body so that they disagree.
   `-32020` is a header mismatch.
3. No. Empty capabilities declare no form support; the server must not send an elicitation and
   returns `-32021` if it cannot continue without one.
4. No. It is optional. The client must then handle `-32022` on any request.
</details>

## Read next in the spec

Continues in: [13.3 A session in LSP](13-editor-protocols.md#133-a-session-in-lsp), [17.1 Gateway and registry](17-running-at-scale.md#171-gateway-and-registry).

[Basic protocol: statelessness and `_meta`](https://modelcontextprotocol.io/specification/2026-07-28/basic),
[Discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover),
[Versioning and compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning).
