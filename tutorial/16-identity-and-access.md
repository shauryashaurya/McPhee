# 16. Production identity and access

You will be able to:
- follow the full discovery of a protected MCP server, from the first 401 to a token with the right
  audience;
- explain how Enterprise-Managed Authorization lets the company's identity provider decide who
  reaches which server;
- give a service with no user its own credentials;
- review a tool configuration for least privilege and credential exposure.

Lesson 8.2 showed a server checking a token's audience and scope. This chapter is about where the
token comes from in a company, checked against the specification and extension pages on
2027-01-02. The token checks in lesson 8 were recorded; the flows here were not. Words used below:
- **Identity provider (IdP)**: the company's sign-in system, such as Okta or Entra ID. It knows who
  each person is and which groups they are in.
- **Least privilege**: every agent, service and person gets only the access its job needs.

## 16.1 Discovery from the first 401

An HTTP MCP server "MUST" publish Protected Resource Metadata (RFC 9728), and clients "MUST" use it
to find the authorization server
([Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)):

1. The client calls the server without a token and gets `401` with a `WWW-Authenticate` header
   pointing at the resource metadata, and ideally the `scope` needed.
2. It reads the metadata and learns the authorization server.
3. It reads the authorization server's metadata (RFC 8414 or OpenID Connect Discovery).
4. It identifies itself, preferably with a **Client ID Metadata Document**: a URL the client hosts
   that describes it. Pre-registration also works. Dynamic Client Registration is deprecated.
5. It runs the OAuth 2.1 authorization code flow with PKCE, sending `resource` set to the server's
   canonical URI (RFC 8707) in both the authorization and token requests.
6. It checks the `iss` parameter of the response (RFC 9207), which the 2026-07-28 release made
   mandatory to stop mix-up attacks, and stores credentials keyed by issuer.
7. It calls the server with `Authorization: Bearer ...`, never in the query string.

If a later call needs more, the server answers `403` with the extra scope and the client steps up,
asking for the union of old and new scopes. The security guidance is to start with a minimal scope
and avoid wildcard scopes
([Security best practices](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices)).

## 16.2 Enterprise-Managed Authorization

With plain OAuth every person consents to every server. In a company of 20,000 people that is
20,000 people deciding which servers may read company data. **Enterprise-Managed Authorization**
(`io.modelcontextprotocol/enterprise-managed-authorization`, Stable) makes the IdP the authority
instead ([EMA extension](https://modelcontextprotocol.io/extensions/auth/enterprise-managed-authorization),
[announcement](https://blog.modelcontextprotocol.io/posts/enterprise-managed-auth/)):

1. The person signs in to the MCP client through the company IdP (single sign-on). The client keeps
   the identity assertion: an OpenID ID Token or a SAML assertion.
2. The client exchanges it at the IdP (RFC 8693 token exchange) for an **ID-JAG**, an Identity
   Assertion JWT Authorization Grant, with `audience` set to the MCP authorization server.
3. The IdP applies policy (group, role, conditional access) and issues the ID-JAG or refuses.
4. The client presents the ID-JAG to the MCP authorization server's token endpoint with the
   `urn:ietf:params:oauth:grant-type:jwt-bearer` grant and receives an access token.
5. The client calls the MCP server with that token.

Administrators define policy once; people get their approved servers at first sign-in with no
consent screens. Revoking access at the IdP stops new ID-JAGs, but tokens already issued keep
working until they expire. That is a reason to keep access tokens short-lived. Clients with support
include Claude, Claude Code and VS Code (preview), per the announcement.

## 16.3 Services with no user: client credentials

A nightly reconciliation job (lesson 12.2) has no person to sign in. The **OAuth Client
Credentials** extension (`io.modelcontextprotocol/oauth-client-credentials`, Stable) covers
"machine-to-machine" access
([Client credentials](https://modelcontextprotocol.io/extensions/auth/oauth-client-credentials)).
The client authenticates in one of two ways:

| Method | Token request carries | Note |
|---|---|---|
| JWT bearer assertion (RFC 7523), recommended | `grant_type=client_credentials`, `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`, `client_assertion`, `resource` | a short signed JWT; `iss` and `sub` are the client id, `aud` the authorization server |
| Client secret | `grant_type=client_credentials`, `client_id`, `client_secret`, `resource` | long-lived; rotate and store in a secrets manager |

If a person should authorise the access, use the normal flow of 16.1 instead.

## 16.4 Least privilege and credential exposure

CCAR-P Domain 3 opens with "Least-Privilege Tool Configuration" and "Authentication and
Authorization Posture": identifying "credential exposure and privilege escalation risks" and the
mitigation for each
([CCAR-P exam guide v1.1](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf)).
The common findings:

| Finding | Risk | Mitigation |
|---|---|---|
| The MCP server forwards the client's token to a downstream API | token passthrough; forbidden | the server gets its own token for the downstream API |
| One shared service account for every user | any user can act as any other; no per-person audit | per-user tokens via 16.1 or 16.2 |
| A token in `.mcp.json` committed to git | leaked credential | `${VAR}` expansion; a secrets manager (lesson 9.4) |
| A research subagent holds `delete_record` | a misled agent can destroy data | remove the tool from that agent (lesson 9.3) |
| An agent with a shell and a cloud admin CLI | the CLI's full rights, not a scoped tool's | a narrow MCP tool with its own scoped token |
| Scopes `*` or every scope in `scopes_supported` | one stolen token does everything | minimal scopes, step-up on 403 |
| An MCP proxy with one static client id and saved consent | confused deputy: another client rides the consent | per-client consent, exact `redirect_uri` match |

## Check yourself

1. Which request parameter binds a token to one MCP server?
2. The IdP removes a person from the finance group at 10:00. Their access token expires at 10:45.
   What happens at 10:20, and what limits it?
3. A CI job calls an MCP server. Which extension, and which client authentication is recommended?

<details><summary>Answers</summary>

1. `resource`, the server's canonical URI, sent in the authorization and token requests; the server
   then checks the audience.
2. The existing token still works until 10:45; no new ID-JAG will be issued. Short token lifetimes
   limit the window.
3. OAuth Client Credentials, with a JWT bearer assertion rather than a long-lived secret.
</details>

## Read next

[Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization),
[Enterprise-Managed Authorization](https://modelcontextprotocol.io/extensions/auth/enterprise-managed-authorization),
[Security best practices](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices).
