// Pick a randomized variant: first an outcome, then a variant with that outcome, so answers are not all the same
import { rng, seedFor } from './random.js';

export function pickVariant(pool, seed, key) {
  const rand = rng(seedFor(seed, key));
  const kinds = [...new Set(pool.map((v) => v.outcome))];
  const kind = kinds[Math.floor(rand() * kinds.length)];
  const same = pool.filter((v) => v.outcome === kind);
  return pool.indexOf(same[Math.floor(rand() * same.length)]);
}

// Answer choices for an example: input_required only where the example asks for input
export const choicesFor = (x) => (x.kind === 'confirm' ? ['A result', 'A result with isError', 'A JSON-RPC error', 'input_required'] : ['A result', 'A result with isError', 'A JSON-RPC error']);
