# 5. Resources, prompts and caching

You will be able to:
- decide what the application should read up front and what the model should fetch on demand;
- expose a family of resources with a URI template;
- write prompts a person can start;
- set `ttlMs` and `cacheScope` so caches are fast and never leak data between users.

## 5.1 Resources or tools

A **resource** is data identified by a URI, read by the application with `resources/read`
([Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)). A tool is
called by the model. The same data can be offered either way, and the choice changes how well an
agent works.

The server for this section is a support knowledge base:

```python
import json
from mcp.server import MCPServer

mcp = MCPServer("support-docs")
ARTICLES = {
    "refund-policy": ("Refund policy", "Refunds within 30 days; over 500 needs a supervisor."),
    "shipping-times": ("Shipping times", "Standard 3 to 5 days; express next day."),
    "returns-label": ("Printing a returns label", "Open the order, choose Return, print the label."),
}

# The application can read the whole catalogue once and put it in front of the model
@mcp.resource("docs://index", description="Every support article: slug, title and summary")
def index() -> str:
    return json.dumps([{"slug": k, "title": t, "summary": s} for k, (t, s) in ARTICLES.items()])

@mcp.resource("docs://articles/{slug}", description="The full text of one support article")
def article(slug: str) -> str:
    return ARTICLES[slug][1]

# The model calls this when it decides it needs to search
@mcp.tool(description="Search support articles by keyword. Returns matching slugs only.")
def search_docs(query: str) -> list[str]:
    return [k for k, (t, s) in ARTICLES.items() if query.lower() in (t + " " + s).lower()]
```

```js
server.registerResource('index', 'docs://index', { description: 'Every support article: slug, title and summary' },
  async (uri) => ({ contents: [{ uri: uri.href, text: JSON.stringify(Object.entries(ARTICLES).map(([slug, [title, summary]]) => ({ slug, title, summary }))) }] }));
server.registerResource('article', new ResourceTemplate('docs://articles/{slug}', { list: undefined }), { description: 'The full text of one support article' },
  async (uri, { slug }) => ({ contents: [{ uri: uri.href, text: ARTICLES[slug][1] }] }));
```

**Recorded** (Python):

| Request | Reply |
|---|---|
| `resources/list` | one resource, `docs://index`. The template is not in this list; it is returned by `resources/templates/list` |
| `resources/read docs://index` | the whole catalogue as one JSON text |
| `resources/read docs://articles/refund-policy` | that article: the template filled in `slug` |
| `tools/call search_docs {"query": "refund"}` | `["refund-policy"]` |
| `tools/call search_docs {"query": "chargeback"}` | `[]`: a successful, empty result |
| `resources/read docs://guides/setup` | JSON-RPC error `-32602` "Unknown resource: docs://guides/setup" |

The `chargeback` row is the reason to offer the catalogue as a resource. With only the search tool,
a model that finds nothing keeps trying other words. With the index in its context, it can see that
no article covers chargebacks and say so.

Guidelines:
- Use a **resource** for context the application can decide to attach: a file, a schema, a
  catalogue, a config. In Claude Code a person attaches one by typing `@server:uri`
  ([Claude Code and MCP](https://code.claude.com/docs/en/mcp)).
- Use a **tool** for questions nobody could predict, for actions, and for data too large to attach.
- Offer both when it helps: an index as a resource and a search tool for the long tail.

Resource-not-found is `-32602` in this revision (it was `-32002` before; clients should still accept
`-32002` from older servers) ([Error Codes](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#error-codes)).
The Python SDK matches this. If a template function itself raises, the recorded code is `-32603`
instead ([docs/DATA.md](../archive/docs/DATA.md)).

A `file://` resource server **MUST** clean up paths so that `../` cannot escape the allowed folder
([resources, security considerations](https://modelcontextprotocol.io/specification/2026-07-28/server/resources#security-considerations)).

## 5.2 Prompts

A **prompt** is a template a person chooses, such as a slash command. `prompts/get` returns messages
for the host to put into the conversation; nothing runs on the server
([Prompts](https://modelcontextprotocol.io/specification/2026-07-28/server/prompts)).

**Recorded** (chapter 1 server):

```json
"result": {
  "description": "Draft a restock note",
  "messages": [{ "role": "user", "content": { "type": "text", "text": "Write a restock note for apple." } }],
  "resultType": "complete"
}
```

Use prompts to package a workflow your users repeat: "review this pull request against our
checklist", "draft the weekly incident summary". Prompt arguments are filled in by the person, so
treat them as untrusted input, like any other.

## 5.3 Caching: ttlMs and cacheScope

This revision requires caching hints on every complete result of `server/discover`, `tools/list`,
`prompts/list`, `resources/list`, `resources/templates/list` and `resources/read`
([Caching](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/caching)):

- `ttlMs`: how many milliseconds the client may treat the result as fresh, like HTTP
  `Cache-Control: max-age`. `0` means stale at once.
- `cacheScope`: who may reuse it. `"public"`: any client or shared gateway may serve it to any user.
  `"private"`: only for the same authorization context (the same access token).

```python
from mcp.server import MCPServer
from mcp.server.caching import CacheHint

def build(hint):
    hints = {"resources/read": hint} if hint else None
    mcp = MCPServer("prices", cache_hints=hints)

    @mcp.resource("price://list", description="Price list")
    def price_list() -> str:
        return "apple 1, pear 2"

    return mcp

build(CacheHint(ttl_ms=60000, scope="public"))
```

```js
const server = new McpServer({ name: 'prices', version: '1.0.0' },
  { cacheHints: { 'resources/read': { ttlMs: 60000, cacheScope: 'public' } } });
```

**Recorded:**

| Server setting | `ttlMs` | `cacheScope` | Who may reuse the result |
|---|---|---|---|
| no hint configured (the default) | 0 | private | nobody: stale at once |
| public, 60 s | 60000 | public | any user of a shared cache, for a minute |
| private, 60 s | 60000 | private | only the same user, for a minute |

The defaults are safe: nothing is cached and nothing is shared. Every list and read in chapters 1 to
4 came back with `ttlMs: 0, cacheScope: "private"` for that reason.

Rules that catch people out:
- `public` is a promise that the result has no user-specific data. If `tools/list` is filtered by
  the caller's permissions, it is **private**, even on an authenticated endpoint. A gateway caching a
  filtered list as public would show one user's tools to another.
- `cacheScope` is not access control. Check permissions on every call anyway.
- The cache key is the method plus the parameters that affect the result (`uri`, `cursor`). Never
  cache a retry that carries `inputResponses` or `requestState` (chapter 6).
- TTL is not a polling interval. Re-fetch when you need the data and it is stale; if you poll, add
  jitter and backoff.
- A change notification (chapter 7) makes a cached result stale at once, even inside its TTL.
- With pagination, each page is cached on its own with its own TTL, and all pages of one list use
  the same `cacheScope` ([Pagination](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/pagination)).

## Check yourself

1. An agent answers support questions and keeps calling `search_docs` with new words when nothing
   matches. What would you change on the server?
2. `tools/list` returns different tools for admins and for other users. Which `cacheScope`?
3. A price list changes every few minutes and is the same for everyone. What hints would you set,
   and what else can tell clients it changed?
4. A template `docs://articles/{slug}` is read with a slug that does not exist, and the function
   raises `KeyError`. What does the Python SDK return, and what would be better?

<details><summary>Answers</summary>

1. Expose the catalogue as a resource (`docs://index`) so the host can attach it. The model can then
   see what exists, and that nothing covers the question.
2. `"private"`. The list depends on who is asking.
3. `cacheScope: "public"` with a TTL shorter than the change interval, such as 60000. Advertise
   `listChanged` or resource subscriptions (chapter 7) so a change makes caches stale at once.
4. Recorded: a template function that raises gives `-32603` (internal error), which tells the client
   the server is broken. Better: check the slug first and report "not found" the way your SDK
   documents for missing resources, then send a test `resources/read` to confirm the client gets
   `-32602`, which it can act on.
</details>

## Read next in the spec

Continues in: [17.1 Gateway and registry](17-running-at-scale.md#171-gateway-and-registry), [18.3 Controls that evidence compliance](18-governance-and-rollout.md#183-controls-that-evidence-compliance).

[Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources),
[Prompts](https://modelcontextprotocol.io/specification/2026-07-28/server/prompts),
[Caching](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/caching).
