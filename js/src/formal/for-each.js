import { planReduction } from '../meta/real-reductions.js';
// The for-each loop of the meta language is lowered and raised in
// meta/for-each.js; this rule decides which languages keep it.

import { node, rewrite, walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import { isPlain, lowerForEach } from '../meta/for-each.js';

export { raiseForEach } from '../meta/for-each.js';

// A character array can only hold elements of one byte width. Use the
// runtime's allocatable strings throughout a program when lengths differ
// or there is no first element to supply the constructor's type.
const utf8 = new globalThis.TextEncoder();
function variableWidth(item) {
  if (item.kind !== 'ArrayLiteral' || item.type !== 'array<text>') {
    return false;
  }
  const sizes = new Set(
    item.elements.map((element) =>
      element.kind === 'Text' ? utf8.encode(element.value).length : undefined
    )
  );
  return sizes.size !== 1 || sizes.has(undefined);
}

function boxTextValue(item) {
  const field =
    item.kind === 'NewArray' && item.type === 'array<text>'
      ? 'fill'
      : item.kind === 'IndexAssignment' && item.type === 'text'
        ? 'value'
        : undefined;
  return field
    ? {
        ...item,
        [field]: node('Call', { callee: 'ut_key', arguments: [item[field]] }),
      }
    : item;
}

// Languages without a for-each loop write a counting loop over an index, and
// so do loops that change their own variable or array.
export function expandForEach(program, { to, target = to }) {
  if (to === 'bash' && planReduction(program)) {
    return program;
  }
  // A named directory listing has C array storage in Objective-C. The
  // indexed loop can reuse the binding without repeating the file operation.
  const boxed = (item) =>
    item.kind === 'Declaration' &&
    (item.value?.operation === 'map-keys' ||
      ['ReadFileLines', 'TextCharacters', 'ListDirectory'].includes(
        item.value?.kind
      ) ||
      (to === 'fortran' && item.value?.kind === 'ProcessArguments'));
  const keys = new Set();
  let boxTextArrays = false;
  if (to === 'objc' || to === 'fortran') {
    walk(program, (item) => {
      boxTextArrays ||= to === 'fortran' && variableWidth(item);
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
  if (to !== 'fortran' || (!keys.size && !boxTextArrays)) {
    return expanded;
  }
  // A derived element type avoids padding every string to the same length.
  return rewrite(expanded, (item) => {
    if (
      boxed(item) ||
      (boxTextArrays &&
        item.kind === 'Declaration' &&
        item.type === 'array<text>')
    ) {
      return { ...item, type: 'array<ut-key>' };
    }
    if (boxTextArrays && item.kind === 'Program') {
      return { ...item, boxTextArrays };
    }
    return item.kind === 'Index' &&
      (keys.has(item.array.name) ||
        (boxTextArrays && item.array.type === 'array<text>'))
      ? node('Call', {
          callee: 'ut_map_key_text',
          arguments: [item],
          type: 'text',
        })
      : boxTextArrays
        ? boxTextValue(item)
        : item;
  });
}
