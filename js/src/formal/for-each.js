import { planReduction } from '../meta/real-reductions.js';
// The for-each loop of the meta language is lowered and raised in
// meta/for-each.js; this rule decides which languages keep it.

import { declaredNames } from '../meta/names.js';
import { node, rewrite, walk } from '../meta/tree.js';
import { languageSyntax } from './languages.js';
import {
  isPlain,
  lowerForEach,
  raiseForEach as raiseLoops,
  usedNames,
} from '../meta/for-each.js';

// Keep the operation at the loop site so a failed listing still fails
// there, and both the length and element reads use the same snapshot.
function bindListings(program) {
  const used = new Set([...declaredNames(program), ...usedNames(program)]);
  let next = 1;
  return rewrite(program, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    item.statements = item.statements.flatMap((loop) => {
      if (loop.kind !== 'ForEach' || loop.array.kind !== 'ListDirectory') {
        return [loop];
      }
      let name;
      do {
        name = `ut-listing${next++}`;
      } while (used.has(name));
      const value = loop.array;
      const type = 'array<text>';
      loop.array = node('Name', { name, type });
      return [node('Declaration', { name, type, value, mutable: false }), loop];
    });
    return item;
  });
}

export function raiseForEach(program, { from } = {}) {
  const raised = raiseLoops(program);
  if (from?.split('@')[0] !== 'objc') {
    return raised;
  }
  // Fold only adjacent, single-use snapshot bindings.
  return rewrite(raised, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const statements = [];
    for (const [index, loop] of item.statements.entries()) {
      const binding = statements.at(-1);
      if (
        loop.kind === 'ForEach' &&
        loop.array.kind === 'Name' &&
        binding?.kind === 'Declaration' &&
        binding.value?.kind === 'ListDirectory' &&
        binding.name === loop.array.name &&
        /^ut-listing[1-9][0-9]*$/u.test(binding.name) &&
        !usedNames(loop.body).has(binding.name) &&
        !usedNames(item.statements.slice(index + 1)).has(binding.name)
      ) {
        loop.array = statements.pop().value;
      }
      statements.push(loop);
    }
    item.statements = statements;
    return item;
  });
}

// A character array can only hold elements of one byte width. Use the
// runtime's allocatable strings throughout a program when lengths differ
// or there is no first element to supply the constructor's type.
const utf8 = new globalThis.TextEncoder();
function needsBoxedText(item) {
  // A local array with deferred character length can leave its length
  // descriptor uninitialized in gfortran. Direct literal arguments have
  // no such descriptor and can still use the native fixed-width form.
  if (
    item.kind === 'Declaration' &&
    item.type === 'array<text>' &&
    item.value?.kind === 'ArrayLiteral'
  ) {
    return true;
  }
  if (item.kind === 'ArrayAppend' && item.array.type === 'array<text>') {
    return true;
  }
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
  if (to === 'objc') {
    program = bindListings(program);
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
      boxTextArrays ||= to === 'fortran' && needsBoxedText(item);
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
