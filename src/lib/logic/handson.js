// Hands-on checks for the host side of MCP: a Claude Code .mcp.json, and Agent SDK style hooks
import agents from '../../../data/agents.json';
export { runHookSource } from './hookrun.js';

// The rules come from the Claude Code MCP documentation (checked 2027-01-01)
export const CONFIG_START = `{
  "mcpServers": {
    "tracker": {
      "url": "https://tracker.example.com/mcp",
      "headers": {
        "Authorization": "Bearer tk_live_51Hx9QpLm2"
      }
    }
  }
}
`;

export function checkConfig(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return [{ id: 'json', ok: false, why: 'Not valid JSON: ' + e.message }]; }
  const t = doc?.mcpServers?.tracker;
  const auth = t?.headers?.Authorization ?? '';
  return [
    { id: 'json', ok: true, why: 'Valid JSON.' },
    { id: 'server', ok: !!t, why: t ? 'Defines mcpServers.tracker.' : 'Put the server under mcpServers, named tracker.' },
    { id: 'type', ok: ['http', 'streamable-http'].includes(t?.type), why: ['http', 'streamable-http'].includes(t?.type) ? 'type says it is a remote HTTP server.' : 'Add "type": "http". An entry with a url and no type is a configuration error.' },
    { id: 'url', ok: t?.url === 'https://tracker.example.com/mcp', why: t?.url === 'https://tracker.example.com/mcp' ? 'Points at the tracker endpoint.' : 'Keep the url https://tracker.example.com/mcp.' },
    { id: 'secret', ok: auth === 'Bearer ${TRACKER_TOKEN}', why: auth === 'Bearer ${TRACKER_TOKEN}'
      ? 'The token comes from each person\'s TRACKER_TOKEN, so the file is safe to commit.'
      : /:-/.test(auth) ? 'A :-default would put a token in the file. Use Bearer ${TRACKER_TOKEN} with no default.'
      : 'This file is committed, so the token must not be in it. Use Bearer ${TRACKER_TOKEN}.' },
  ];
}

export const HOOK_START = `// Called once for each hook event. Return {} for no decision.
// input.hook_event_name is 'PreToolUse' or 'PostToolUse'.
function onHook(input) {
  return {};
}
`;

// "headers\n\n{json}" or "HTTP 200\n\n{json}", as the recorded steps show them
const body = (text) => JSON.parse(text.slice(text.indexOf('\n\n') + 2));
const stepText = (run, label) => run.steps.find((s) => s[0] === label)[1];

// The three calls from the hooks workstation, as a host would hand them to its hooks
export function hookInputs() {
  const r = agents.hooks.runs;
  const base = { session_id: 's-1', cwd: '/home/you/shop', tool_use_id: 'toolu_01' };
  const args = (k) => body(stepText(r[k], 'Client sends')).params.arguments;
  const answer = body(stepText(r['2|0'], 'Server answers')).result;
  return [
    { ...base, hook_event_name: 'PreToolUse', tool_name: 'mcp__payments__refund', tool_input: args('0|0') },
    { ...base, hook_event_name: 'PreToolUse', tool_name: 'mcp__payments__refund', tool_input: args('1|0') },
    { ...base, hook_event_name: 'PostToolUse', tool_name: 'mcp__orders__lookup_order', tool_input: args('2|0'), tool_response: answer.structuredContent || JSON.parse(answer.content[0].text) },
  ];
}

export function checkHooks(results) {
  const err = results.find((r) => r.error);
  if (err) return [{ id: 'run', ok: false, why: 'Your hook did not run: ' + err.error }];
  const [small, big, look] = results.map((r) => r.output?.hookSpecificOutput || {});
  const denied = (h) => h.permissionDecision === 'deny';
  const dated = look.hookEventName === 'PostToolUse' && /2026-01-01/.test(String(look.additionalContext ?? '') + JSON.stringify(look.updatedToolOutput ?? ''));
  return [
    { id: 'allow', ok: !denied(small), why: denied(small) ? 'A refund of 120 is within policy. Return {} or allow it.' : 'Refund of 120 goes ahead.' },
    { id: 'deny', ok: denied(big) && big.hookEventName === 'PreToolUse' && !!big.permissionDecisionReason,
      why: denied(big) ? (big.permissionDecisionReason ? 'Refund of 900 is denied with a reason the model can act on.' : 'Add permissionDecisionReason so the model knows what to do instead.') : 'Deny the refund of 900: hookSpecificOutput with hookEventName PreToolUse, permissionDecision deny and a permissionDecisionReason.' },
    { id: 'date', ok: dated, why: dated ? 'The model gets 2026-01-01 next to the Unix time.' : 'For PostToolUse, read tool_response.placed_at and give the model an ISO 8601 date, in additionalContext or updatedToolOutput.' },
  ];
}
