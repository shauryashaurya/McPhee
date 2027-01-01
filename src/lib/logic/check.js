// Compare live replies with recorded ones, and check build steps against their expectations
export const OUTCOMES = ['A result', 'A result with isError', 'A JSON-RPC error', 'input_required'];

export function outcomeOf(reply) {
  if (!reply || typeof reply !== 'object') return 'No reply';
  if (reply.error) return 'A JSON-RPC error';
  if (reply.result?.resultType === 'input_required') return 'input_required';
  return reply.result?.isError ? 'A result with isError' : 'A result';
}

// Same JSON with keys sorted and requestState values hidden, as it differs on every run
export function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, k === 'requestState' ? '*' : canon(v[k])]));
  return v;
}

// Index of the first live call that differs from the recording, or -1 when all match
export function firstDifference(want, got) {
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    const a = want[i], b = got[i];
    if (!a || !b || a.status !== b.status || JSON.stringify(canon(a.reply)) !== JSON.stringify(canon(b.reply))) return i;
  }
  return -1;
}

// One line per expectation of a build step
export function checkStep(expect, got) {
  return expect.map((e, i) => {
    const r = got[i] && got[i].reply;
    const outcome = outcomeOf(r);
    const has = !e.contains || JSON.stringify(r || '').includes(e.contains);
    return { want: e.outcome + (e.contains ? ', containing ' + e.contains : ''), got: outcome, ok: outcome === e.outcome && has };
  });
}
