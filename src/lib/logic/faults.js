// A rejected request as selectable lines, and which line holds the fault
import { show, headerText } from './show.js';

export function faultLines(fault) {
  const lines = (headerText(fault.headers) + '\n\n' + show(fault.body)).split('\n');
  return { lines, bad: lines.findIndex((l) => l.includes(fault.mark)) };
}

export const failed = (reply) => !!reply.error || !!(reply.result && reply.result.isError);
