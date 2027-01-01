// The recorded calls of an example as a list of messages to step through
import { show, headerText } from './show.js';

export function exchange(x) {
  const steps = [];
  for (const c of x.calls) {
    steps.push({ label: c.body.method + ' (id ' + c.body.id + ')', dir: 'req', text: headerText(c.headers) + '\n\n' + show(c.body) });
    const r = c.reply.result;
    const label = r && r.resultType === 'input_required' ? 'input_required' : r && r.isError ? 'result, isError' : c.reply.error ? 'error' : 'result';
    steps.push({ label, dir: 'res', text: 'HTTP ' + c.status + '\n\n' + show(c.reply) });
  }
  if (x.kind === 'confirm') steps.splice(2, 0, { label: 'the person is asked: ' + x.extra, dir: 'human',
    text: 'No protocol message.\nThe first request is already over.\nThe client shows the form and waits for the person.' });
  return steps;
}
