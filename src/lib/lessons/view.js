// Helpers the activity screens share
import { stations, stationsTs } from '../data.js';
import { stepLabel, stepDir } from '../logic/station.js';
import { rng, shuffle, seedFor } from '../logic/random.js';

// A recorded run as Exchange steps
export const stepsOf = (run) => run.steps.map(([label, text]) => ({ label: stepLabel(label, text), dir: stepDir(label), text }));
export const recordedRun = (ref, ts = false) => (ts ? stationsTs : stations)[ref.id]?.runs?.[ref.run];

// The same order for one learner and activity, a different one for the next learner
export const mixed = (list, seed, key) => shuffle(list.map((x, i) => ({ ...x, i })), rng(seedFor(seed, key)));

export const KIND = {
  assign: 'Sort', order: 'Put in order', choice: 'Decide', predict: 'Predict, then see the recording', debug: 'Find the fault',
  lab: 'Lab: live server', fix: 'Fix the server', code: 'Write code', hands: 'Hands-on', build: 'Build a server',
};
