import { planReduction } from '../meta/real-reductions.js';
// The for-each loop of the meta language is lowered and raised in
// meta/for-each.js; this rule decides which languages keep it.

import { walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import { isPlain, lowerForEach } from '../meta/for-each.js';

export { raiseForEach } from '../meta/for-each.js';

// Languages without a for-each loop write a counting loop over an index, and
// so do loops that change their own variable or array.
export function expandForEach(program, { to, target = to }) {
  if (to === 'bash' && planReduction(program)) {
    return program;
  }
  const keys = new Set();
  if (to === 'objc') {
    walk(program, (item) => {
      if (item.kind === 'Declaration' && item.value?.operation === 'map-keys') {
        keys.add(item.name);
      }
    });
  }
  const native = to === 'sql' || Boolean(languageSyntax(target).forEach);
  return lowerForEach(
    program,
    (loop) =>
      (native ||
        (to === 'rocq' &&
          ['ReadFileLines', 'ProcessArguments'].includes(loop.array.kind)) ||
        (to === 'objc' &&
          !keys.has(loop.array.name) &&
          loop.array.operation !== 'map-keys' &&
          ['set<text>', 'array<text>'].includes(loop.array.type))) &&
      isPlain(loop)
  );
}
