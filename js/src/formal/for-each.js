import { planReduction } from '../meta/real-reductions.js';
// The for-each loop of the meta language is lowered and raised in
// meta/for-each.js; this rule decides which languages keep it.

import { node, rewrite, walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import { isPlain, lowerForEach } from '../meta/for-each.js';

export { raiseForEach } from '../meta/for-each.js';

// Languages without a for-each loop write a counting loop over an index, and
// so do loops that change their own variable or array.
export function expandForEach(program, { to, target = to }) {
  if (to === 'bash' && planReduction(program)) {
    return program;
  }
  const boxed = (item) =>
    item.kind === 'Declaration' &&
    (item.value?.operation === 'map-keys' ||
      ['ReadFileLines', 'TextCharacters'].includes(item.value?.kind) ||
      (to === 'fortran' && item.value?.kind === 'ProcessArguments'));
  const keys = new Set();
  if (to === 'objc' || to === 'fortran') {
    walk(program, (item) => {
      if (boxed(item)) {
        keys.add(item.name);
      }
    });
  }
  const native = to === 'sql' || Boolean(languageSyntax(target).forEach);
  const expanded = lowerForEach(
    program,
    (loop) =>
      (native ||
        (to === 'rocq' &&
          ['ReadFileLines', 'ProcessArguments'].includes(loop.array.kind)) ||
        (to === 'objc' &&
          !keys.has(loop.array.name) &&
          loop.array.operation !== 'map-keys' &&
          !['ReadFileLines', 'TextCharacters'].includes(loop.array.kind) &&
          ['set<text>', 'array<text>'].includes(loop.array.type))) &&
      isPlain(loop)
  );
  if (to !== 'fortran' || !keys.size) {
    return expanded;
  }
  // A derived element type avoids padding every string to the same length.
  return rewrite(expanded, (item) => {
    if (boxed(item)) {
      return { ...item, type: 'array<ut-key>' };
    }
    return item.kind === 'Index' && keys.has(item.array.name)
      ? node('Call', {
          callee: 'ut_map_key_text',
          arguments: [item],
          type: 'text',
        })
      : item;
  });
}
