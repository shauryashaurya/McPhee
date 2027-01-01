# 17. Running MCP at scale

You will be able to:
- design the control plane a company puts in front of its MCP servers: a gateway and a registry;
- make retries safe for tools with side effects;
- instrument an MCP integration so a silent failure shows up;
- evaluate tool use before a change reaches production.

Nothing in this chapter was recorded; sources are linked inline, checked 2027-01-02. Words used
below:
- **Control plane**: the systems that decide what may run and record what did (policy, catalogue,
  audit), as opposed to the **data plane** that carries the calls.
- **Side effect**: a change outside the call itself: money moved, an email sent, a row written.

## 17.1 Gateway and registry

At the MCP Dev Summit in April 2026, speakers from AWS, Uber, Docker, Kong and Solo.io arrived at the
same shape: a central gateway paired with a registry
([AAIF summit report](https://aaif.io/blog/mcp-is-now-enterprise-infrastructure-everything-that-happened-at-mcp-dev-summit-north-america-2026)).
The specification defines neither; they are deployment patterns built on its features.

| Component | Job | Built on |
|---|---|---|
| Registry | the catalogue of approved servers: owner, version, data class, allowed groups | `server.json` metadata |
| Gateway | one endpoint in front of many servers: authentication, policy, routing, audit | headers (3.2), namespacing (9.1) |
| Identity provider | who may reach which server | EMA (16.2) |

The official **MCP Registry** (in preview) is a metadata catalogue of publicly accessible servers.
It stores `server.json` records with reverse-DNS names such as `io.github.user/server-name`, points to
packages on npm, PyPI or Docker Hub, and is meant to be consumed by aggregators. It does not host
code and does not accept private servers
([Registry about](https://modelcontextprotocol.io/registry/about)). A company therefore runs its own
internal catalogue for private servers, and may import public entries after review.

A gateway must keep the rules of the earlier lessons:
- route `tools/call` by the `Mcp-Name` header, and reject requests whose headers and body disagree
  (3.2);
- prefix tool names by server, with a map back (9.1);
- never serve a `private` cached result to another user (5.3);
- check tokens for its own audience and get its own token for each server behind it: no
  passthrough (8.2);
- defend itself like any local server: the summit report describes a DNS rebinding flaw found in one
  gateway.

Because 2026-07-28 is stateless, servers behind the gateway scale like any HTTP service, with no
sticky sessions
([AAIF, 2026-07-28](https://aaif.io/blog/mcp-graduates-to-enterprise-infrastructure-stateless-architecture-formal-governance-and-security)).

## 17.2 Retries, idempotency and backoff

CCAR-P sample question 2 describes an agent that files expense reimbursements. During a surge of
rate-limit errors, a client wrapper retries every failed request with exponential backoff. Some
requests timed out on the client after the payments tool had already run, and employees were paid
twice. The answer: "Attach an idempotency key to each payment call so that the payments tool returns
the original result when a retried request repeats an action it has already completed"
([CCAR-P exam guide v1.1](https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946420/Claude_Certified_Architect_-_Professional_Exam_Guide_Updated_Dec_7.pdf),
sample 2).

| Control | Fixes | Does not fix |
|---|---|---|
| Idempotency key per intended action | duplicate side effects on retry | rate limits |
| Exponential backoff with jitter | many clients retrying in step after an outage | duplicates |
| Honour `429` and `Retry-After` | hammering a limited service | duplicates |
| `isRetryable` in tool errors (4.5) | retrying errors that can never succeed | duplicates |
| Circuit breaker | a failing dependency slowing every call | duplicates |
| Fallback routing | one region or provider down | duplicates |

Only the idempotency key stops duplicates, because only the tool knows what it already did. The key
must be made once per intended action, before the first attempt, and reused on every retry. The
server stores the result under the key and returns it again for a repeat. Lesson 6.3's single-use
`requestState` is the same idea inside MCP.

For backoff, "full jitter" waits a random time between 0 and `min(cap, base * 2^attempt)`, which
spreads retries out better than a fixed exponential delay
([Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)).
A circuit breaker stops calling a dependency after repeated failures and tries again later
([Circuit breaker](https://martinfowler.com/bliki/CircuitBreaker.html)). Long jobs belong in the
Tasks extension (lesson 10) rather than behind a long client timeout.

## 17.3 Observability and audit

CCAR-P lists "Instrumentation and Monitoring Gaps": a described failure went undetected, and the
candidate picks the monitoring that would have surfaced it. Record enough to answer three questions
about any call: who asked, what ran, and what came back.

| Signal | Record | Catches |
|---|---|---|
| Audit log, per tool call | user, client, server, tool, arguments digest, result type, decision of any hook | misuse, compliance evidence |
| Trace, one per agent turn | each model call and tool call as a span, with timing | slow steps, retry storms |
| Metrics | calls, errors by `errorCategory`, `isError` rate, p95 latency, tokens, cache hit rate | drift, cost growth |
| Content checks, sampled | whether results were used correctly | wrong answers that return success |

The last row matters most. A tool that returns `isError: false` with the wrong data never shows up
in error dashboards. An agent that stops calling a tool after a description change shows up only
as a drop in that tool's call count. OpenTelemetry is the common standard for traces and metrics
([OpenTelemetry traces](https://opentelemetry.io/docs/concepts/signals/traces/)). Its generative-AI
conventions have moved to a separate repository
([semantic-conventions-genai](https://github.com/open-telemetry/semantic-conventions-genai)); check
there for MCP attribute names rather than trusting a blog post. The WorkOS roadmap review notes that
structured audit trails are not yet part of MCP itself, so build your own at the gateway
([WorkOS](https://workos.com/blog/2026-mcp-roadmap-enterprise-readiness)).

## 17.4 Evaluating tool use

A new tool description, model version or server release can change which tools an agent calls.
Anthropic's guidance is to build evaluations from realistic tasks and read the transcripts
([Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)). CCAR-P
Domain 4 (17%) adds the pieces an architect must get right:

| Skill in the blueprint | In practice for an MCP integration |
|---|---|
| Evaluation coverage gaps | measure accuracy, groundedness, latency, cost, safety and security; a suite that checks only answers misses a leaked record |
| Deriving evaluations from business processes | the success criterion comes from the outcome: "refund issued once, within policy" |
| LLM-as-judge design and bias | watch for position, verbosity and self-preference bias, and for judge drift; calibrate against human review |
| Experimental design | run each case several times: the same prompt can pass once and fail once, so one run per case cannot separate configurations |
| Root-cause isolation from traces | separate prompt failure, retrieval failure, hallucination, tool or subagent error and model mismatch |
| Model version migration | pin, re-tune prompts, re-baseline evaluations, or defer, within the deprecation timeline |

## Check yourself

1. Which single control stops a payment being made twice when a timed-out call is retried?
2. Error rates are flat, but customers say an agent quotes old prices. Which signal was missing?
3. A prompt change passes 48 of 50 cases on one run; the old prompt passed 46. Ship it?

<details><summary>Answers</summary>

1. An idempotency key, created once per intended payment and checked by the tool.
2. Content checks on sampled results, or a freshness check on the price tool's data: the calls
   succeeded.
3. Not on that evidence: a difference of two on one run each can be noise. Run each case several
   times and compare.
</details>

## Read next

[Registry](https://modelcontextprotocol.io/registry/about),
[Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/),
[Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents).
