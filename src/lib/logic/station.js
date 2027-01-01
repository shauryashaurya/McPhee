// Pick the recorded run for the chosen options of a workstation
export function chosen(w, pick = []) {
  return w.axes.map((a, i) => Math.min(pick[i] || 0, a[1].length - 1));
}

export const comboKey = (w, pick) => chosen(w, pick).join('|');
export const runFor = (w, pick) => w.runs[comboKey(w, pick)];

// "Client sends" plus the method inside the message, if any
export function stepLabel(label, text) {
  const m = text.match(/"method": "([^"]+)"/);
  return m ? label + ': ' + m[1] : label;
}

// Before a prediction only the first message is shown
export const visibleSteps = (run, guessed) => (guessed ? run.steps : run.steps.slice(0, 1));

// Which way a recorded step travels: client to server, back, or no protocol message at all
export function stepDir(label) {
  if (/^Host asks the person/.test(label)) return 'human';
  if (/^Host /.test(label)) return 'local';
  if (/^(Client|Another call)/.test(label)) return 'req';
  return 'res';
}
