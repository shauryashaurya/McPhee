// Points for each kind of exercise, as set in docs/SPEC.md
export const QUESTION = [10, 5];
export const FAULT = { first: 5, second: 2 };
export const PREDICT = 2;
export const CODE = [10, 5];
export const STEP = 5;
export const HANDS = 5;

// tried: option indexes in the order picked; index 0 is the right answer
export const solved = (tried = []) => tried.includes(0);
export const questionPoints = (tried = []) => (solved(tried) ? QUESTION[tried.indexOf(0)] ?? 0 : 0);
export const faultPoints = (missed) => (missed ? FAULT.second : FAULT.first);
export const predictPoints = (guess, answer) => (guess === answer ? PREDICT : 0);
// runs: number of runs up to and including the first passing one
export const codePoints = (runs) => (runs ? CODE[Math.min(runs, CODE.length) - 1] : 0);
