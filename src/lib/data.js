// Shipped data and lookups shared by every screen
import concepts from '../../data/concepts.json';
import examples from '../../data/examples.json';
import recorded from '../../data/stations.json';
import recordedTs from '../../data/stations-ts.json';
import agents from '../../data/agents.json';
import agentsTs from '../../data/agents-ts.json';
import variants from '../../data/variants.json';
import exercises from '../../data/exercises.json';
import build from '../../data/build.json';
import multi from '../../data/multi.json';
import rows from '../../data/layout.json';
import protocols from '../../data/protocols.json';

// One workstation per concept: the protocol ones from studio.py, the agent and host ones from agents.py
const stations = { ...recorded, ...agents };
const stationsTs = { ...recordedTs, ...agentsTs };

// Practice items: the MCP examples, then the other-protocol examples recorded on their own SDKs
const practice = [...examples, ...protocols.examples];
export const protoRecs = protocols.recordings;

export { concepts, examples, practice, stations, stationsTs, variants, exercises, build, multi, rows };
// Every scenario that takes a prediction, by id: the workstations plus the multi-server scenario
export const scenarios = { ...stations, multi };

export const GROUP_COLOUR = { Protocol: 'accent', 'Server design': 'teal', Composition: 'amber', Security: 'rose', 'Beyond agents': 'orange', 'Other protocols': 'blue', Production: 'green' };
export const SETS = [['start', 'Start here'], ['insurance', 'Insurance'], ['banking', 'Investment banking'], ['trading', 'Trading'], ['beyond', 'Beyond agents'], ['production', 'Production'], ['protocols', 'Other protocols']];
// Concepts whose example exchange shows only the underlying call
export const BEYOND = ['trust', 'handles', 'progress', 'auth', 'gateway', 'subs', 'tasks', 'migrate', 'adapter', 'wrapapi', 'fit',
  'prodauth', 'ema', 'm2m', 'leastpriv', 'controlplane', 'reliable', 'observe', 'evals', 'gates', 'injection', 'compliance', 'rollout'];

export const conceptById = Object.fromEntries(concepts.map((c) => [c.id, c]));
export const exampleById = Object.fromEntries(practice.map((x) => [x.id, x]));
export const examplesOf = (node) => practice.filter((x) => x.node === node);
