import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// A marker outside Unicode keeps empty results distinct from embedded newlines.
export const endrow = 0x110000;
export const scalars = (text) => Array.from(text, (c) => c.codePointAt(0));
export const rows = (...texts) => texts.flatMap((s) => [...scalars(s), endrow]);

// Each input cell represents one scalar, even on UTF-16 hosts.
export function input(text) {
  const values = scalars(text);
  if (values.some((n) => n >= 0xd800 && n <= 0xdfff)) {
    throw new Error('Unpaired surrogate');
  }
  return {
    size: values.length,
    js: (depth, index = 'pos') =>
      ['let packed = 0;', select(index, values)]
        .filter(Boolean)
        .join('\n')
        .replace(/^/gmu, '  '.repeat(depth)),
    py: (depth) =>
      indent(
        ['packed = 0', lookup('pos', values)].filter(Boolean).join('\n'),
        depth
      ),
  };
}
