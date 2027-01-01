// Runs a learner's function away from the page, so a loop cannot freeze it
import { runHookSource } from '../logic/hookrun.js';

onmessage = (e) => postMessage(runHookSource(e.data.src, e.data.inputs, e.data.name));
