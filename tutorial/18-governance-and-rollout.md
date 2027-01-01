# 18. Governance, safety and rollout

You will be able to:
- place approval gates by reversibility and stakes, so they stop what matters and nothing else;
- map the injection surface of a system that reads MCP results and third-party content;
- choose architectural controls that give evidence for a compliance obligation;
- roll MCP servers out to an organisation with central control in Claude Code.

Nothing in this chapter was recorded; sources are linked inline, checked 2027-01-02. Words used
below:
- **Guardrail**: a control that prevents or catches a misuse path, placed in code, configuration or
  process.
- **Human in the loop**: a person approves a step before it runs.

## 18.1 Approval gates by reversibility and stakes

CCAR-P sample question 3 describes an operations agent with six steps: read the request, look up the
account, draft an update plan, update contact details, change the billing plan (which charges the
customer immediately), and send a confirmation email. The team put an approval gate before every
tool call and requests now wait hours. The right revision keeps a pre-execution gate on the billing
change only, constrains the email to the address already on file, and relies on the audit log to
reverse a wrong contact update
([CCAR-P exam guide v1.1](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf),
sample 3). The rationale: "Reversibility and stakes decide where a gate must sit", and a gate for an
irreversible step "must be deterministic rather than left to the model's judgment."

| Step kind | Control |
|---|---|
| Read only | none |
| Reversible and audited | let it run; log it; make undo possible |
| Constrained output, such as an email to a fixed address | enforce the constraint in code |
| Irreversible or high stakes: money, deletion, external publication | pre-execution human approval, enforced in code |

Enforce in code, as in lesson 9.5: a `PreToolUse` hook, a check in the server, or both. Tool
annotations such as `destructiveHint` help a host decide when to ask, but from an untrusted server
they are only claims (lesson 8.1). A model's self-reported confidence is not a gate.

## 18.2 The injection surface

CCAR-P asks candidates to analyse an architecture "whose model context includes retrieved
documents, tool results, MCP server responses, or third-party Skills, and specifying the controls
that prevent untrusted content from being treated as instruction." Every one of those is text a
model reads, and any of it can carry instructions.

The risk is highest when one agent combines three things: access to private data, exposure to
untrusted content, and a way to send data out. Simon Willison calls this the lethal trifecta
([The lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)), and Amazon
described sorting its MCP servers against it at the April 2026 summit
([AAIF summit report](https://aaif.io/blog/mcp-is-now-enterprise-infrastructure-everything-that-happened-at-mcp-dev-summit-north-america-2026)).

| Control | What it does |
|---|---|
| Split the trifecta across agents | the agent that reads untrusted web pages holds no private data and no send tool |
| Gate outbound actions | sending, posting and paying need approval or a fixed destination (18.1) |
| Pin and review servers and Skills | only approved versions from the registry (17.1) run |
| Treat results as data | never act on instructions found inside a result without a person |
| Keep authority outside the context | limits live in hooks and servers, not in the prompt |

## 18.3 Controls that evidence compliance

The blueprint lists the candidate controls: "data residency and deployment surface, retention and
zero-data-retention configuration, PII detection and redaction, audit logging, tenant isolation."
Pick the one that matches the obligation. CCAR-P sample 1 turns on this: a residency obligation is
met by deploying inside the firm's cloud boundary, and "Zero-data-retention governs how long data is
held, not where it is processed."

| Obligation | Control that evidences it |
|---|---|
| Data must stay in a region or cloud | deployment surface and region; MCP servers hosted there too |
| Data must not be kept by the provider | retention settings or zero data retention |
| Personal data must not reach the model or the logs | PII detection and redaction before the call and before logging |
| Show who did what | audit log at the gateway (17.3), kept as policy requires |
| Customers must never see each other's data | tenant isolation: per-tenant tokens, `private` cache scope (5.3), ownership checks on handles (6.1) |

MCP servers are part of the data path. A compliant model deployment with a server that logs full
tool arguments to a third-party service is not compliant.

## 18.4 Rolling out to an organisation

Claude Code lets an organisation control MCP centrally
([Managed MCP](https://code.claude.com/docs/en/managed-mcp),
[Managed settings](https://code.claude.com/docs/en/managed-settings)):

| Mechanism | Effect |
|---|---|
| `managed-mcp.json` in the system folder (for example `/etc/claude-code/managed-mcp.json` on Linux) | exclusive control: users' own `.mcp.json` and `~/.claude.json` servers stop loading |
| `managedMcpServers` in managed settings | adds remote servers alongside the user's own |
| `deniedMcpServers` | blocks by `serverName`, `serverUrl` (wildcards) or `serverCommand`; checked first, and wins over the allowlist |
| `allowedMcpServers` | unset means no restriction; an empty list means no servers allowed |
| `allowManagedMcpServersOnly: true` | users cannot widen the allowlist in their own settings |

Managed settings take precedence over every other settings file
([Settings](https://code.claude.com/docs/en/settings)). CCAR-P Domain 7 adds packaging: a workflow
proven on one team travels as a plugin (skills, hooks, subagents, commands, MCP configuration)
through a marketplace, with "which controls are enforced centrally versus left to teams" decided up
front.

For the servers themselves, MCP now has a formal deprecation policy: at least twelve months between
a feature's deprecation and its earliest removal
([AAIF, 2026-07-28](https://aaif.io/blog/mcp-graduates-to-enterprise-infrastructure-stateless-architecture-formal-governance-and-security)).
Plan upgrades inside that window, and serve old and new clients together while they overlap
(lesson 10.3).

## 18.5 A production checklist

| Area | Check | Lesson |
|---|---|---|
| Contract | tools shaped around jobs, with schemas, descriptions and actionable errors | 4, 12.4 |
| Identity | per-user tokens through the IdP; services on client credentials | 16 |
| Least privilege | each agent only its tools; minimal scopes | 9.3, 16.4 |
| Control plane | internal registry, gateway with policy and audit | 17.1 |
| Reliability | idempotency keys on side effects, backoff with jitter, Tasks for long work | 17.2, 10 |
| Observability | audit log, traces, metrics, sampled content checks | 17.3 |
| Evaluation | realistic tasks, several runs per case, release gate | 17.4 |
| Safety | gates on irreversible steps, the trifecta split, hooks | 18.1, 18.2 |
| Compliance | residency, retention, redaction, isolation | 18.3 |
| Rollout | managed configuration, allow and deny lists, deprecation plan | 18.4 |

## Check yourself

1. Which of these needs a pre-execution gate: looking up an order, refunding 900, updating a phone
   number?
2. An agent summarises customer emails and can send email. What is the smallest change that breaks
   the trifecta?
3. A server name matches both `allowedMcpServers` and `deniedMcpServers`. Does it load?

<details><summary>Answers</summary>

1. The refund: it moves money and cannot be undone by the agent.
2. Remove its ability to send anywhere but a fixed address, or move sending to a gated step.
3. No. The denylist is checked first and wins.
</details>

## Read next

[CCAR-P exam guide](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf),
[Managed MCP](https://code.claude.com/docs/en/managed-mcp),
[Security best practices](https://modelcontextprotocol.io/specification/2026-07-28/basic/security_best_practices).
