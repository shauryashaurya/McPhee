// JSON for display; long requestState values are shortened
export const STATE_SHOWN = 24;

export function show(v) {
  return JSON.stringify(v, (k, val) => (k === 'requestState' && typeof val === 'string' && val.length > STATE_SHOWN + 12
    ? val.slice(0, STATE_SHOWN) + '... (' + val.length + ' characters)' : val), 2);
}

export const headerText = (headers) => Object.entries(headers).map(([h, v]) => h + ': ' + v).join('\n');
