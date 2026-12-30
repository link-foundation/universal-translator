import { rewrite, text } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { characterCode } from './cpp-characters.js';

// Only materialize the count-and-character overload for portable counts
// and one-byte characters that have the same value with signed char.
function fill(value) {
  if (
    value?.kind !== 'Call' ||
    value.callee !== 'std::string' ||
    value.arguments.length !== 2
  ) {
    return;
  }
  const [count, character] = value.arguments;
  if (
    count.kind !== 'Number' ||
    count.type !== 'integer' ||
    !Number.isInteger(count.value) ||
    count.value < 0 ||
    count.value > 32767 ||
    character.kind !== 'CppCharacter'
  ) {
    return;
  }
  const byte = characterCode(character.raw);
  if (byte !== undefined) {
    return inheritOrigin(
      { ...text(String.fromCharCode(byte).repeat(count.value)), type: 'text' },
      value
    );
  }
}

const utf8 = new globalThis.TextEncoder();

function bytes(item, locals) {
  if (item?.kind === 'Name' && locals.has(item.name)) {
    return utf8.encode(locals.get(item.name).value.value);
  }
}

function integer(item, locals) {
  if (
    item.kind === 'Number' &&
    item.type === 'integer' &&
    Number.isInteger(item.value) &&
    item.value >= 0 &&
    item.value <= 32767
  ) {
    return item.value;
  }
  if (item.kind === 'CppCharacter') {
    return characterCode(item.raw);
  }
  if (item.kind === 'TextUtf8Length') {
    return bytes(item.arguments[0], locals)?.length;
  }
  if (item.kind === 'Index') {
    const index = integer(item.index, locals);
    const byte = bytes(item.array, locals)?.[index];
    return byte < 128 ? byte : undefined;
  }
}

function condition(item, locals) {
  if (
    item.kind === 'Call' &&
    item.callee.endsWith('.empty') &&
    !item.arguments.length
  ) {
    const local = locals.get(item.callee.slice(0, -6));
    return local && local.value.value.length === 0;
  }
  if (item.kind === 'Unary' && item.operator === 'not') {
    const value = condition(item.operand, locals);
    return value === undefined ? undefined : !value;
  }
  if (item.kind !== 'Binary') {
    return;
  }
  if (['or', 'and'].includes(item.operator)) {
    const left = condition(item.left, locals);
    if (left === undefined || left === (item.operator === 'or')) {
      return left;
    }
    return condition(item.right, locals);
  }
  return comparison(item, locals);
}

function comparison(item, locals) {
  if (
    ![item.left, item.right].some((part) =>
      ['Index', 'TextUtf8Length'].includes(part.kind)
    )
  ) {
    return;
  }
  const a = integer(item.left, locals);
  const b = integer(item.right, locals);
  if (
    a !== undefined &&
    b !== undefined &&
    ['equal', 'notEqual'].includes(item.operator)
  ) {
    return item.operator === 'equal' ? a === b : a !== b;
  }
}

// Coalesce writes only before any observable read. A private declaration can
// then hold the resulting string, without changing what an earlier print saw.
function append(call, locals, read) {
  if (
    call.kind !== 'Call' ||
    !call.callee.endsWith('.append') ||
    call.arguments.length !== 1
  ) {
    return false;
  }
  const name = call.callee.slice(0, -7);
  const local = locals.get(name);
  const [arg] = call.arguments;
  if (
    !local ||
    read.has(name) ||
    arg.kind !== 'Text' ||
    arg.value.includes('\0')
  ) {
    return false;
  }
  local.value = inheritOrigin(
    { ...local.value, value: local.value.value + arg.value },
    local.value
  );
  delete local.elementsAssigned;
  return true;
}

function observable(item, locals, read) {
  if (item.kind === 'Name' && locals.has(item.name)) {
    read.add(item.name);
    return true;
  }
  if (item.kind === 'Interpolation') {
    return item.parts.every((part) => observable(part, locals, read));
  }
  return item.kind === 'Text' || item.kind === 'Number';
}

function localString(item) {
  return (
    item.kind === 'Declaration' &&
    item.type === 'text' &&
    item.value?.kind === 'Text' &&
    item.cppFileOrder === undefined
  );
}

function unchanged(item, locals, read) {
  return (
    ['Comment', 'Blank'].includes(item.kind) ||
    (item.kind === 'Print' && observable(item.value, locals, read)) ||
    (item.kind === 'Return' && item.value?.kind === 'Number')
  );
}

// Try a complete lexical scope transactionally. Any escape, other mutation,
// shadowing or unresolved control flow leaves the original block untouched.
function resolve(block) {
  const locals = new Map();
  const read = new Set();
  const statements = [];
  let changed = false;
  for (const item of block.statements) {
    if (localString(item) && !locals.has(item.name)) {
      const local = inheritOrigin({ ...item }, item);
      locals.set(item.name, local);
      statements.push(local);
    } else if (
      item.kind === 'If' &&
      !item.otherwise &&
      condition(item.condition, locals) === false
    ) {
      changed = true;
    } else if (
      item.kind === 'Evaluate' &&
      append(item.expression, locals, read)
    ) {
      changed = true;
    } else if (unchanged(item, locals, read)) {
      statements.push(item);
    } else {
      return block;
    }
  }
  return changed
    ? {
        ...block,
        statements: statements.filter(
          (item) => item.kind !== 'Declaration' || read.has(item.name)
        ),
      }
    : block;
}

export function lowerCppStrings(program, to) {
  if (to === 'cpp' || !program.imports?.includes('#include <string>')) {
    return program;
  }
  return rewrite(program, (item) => {
    if (item.kind === 'Declaration' && item.type === 'text' && item.value) {
      item.value = fill(item.value) ?? item.value;
    }
    return item.kind === 'Block' ? resolve(item) : item;
  });
}
