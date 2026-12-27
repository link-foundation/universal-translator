import { node, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';

// The portable integer type alone cannot distinguish int from long. Require
// the exact return type of an unambiguous function before comparing sizes.
function returnsInt(fn) {
  const origin = sourceOrigin(fn);
  const span = origin?.spans?.[0];
  if (!span || fn.returnType !== 'integer') {
    return false;
  }
  const bytes = new globalThis.TextEncoder().encode(origin.source);
  const header = new globalThis.TextDecoder().decode(bytes.subarray(...span));
  return (
    header.split('(', 1)[0].trim().split(/\s+/u).join(' ') === `int ${fn.name}`
  );
}

function intCalls(program) {
  const functions = new Map();
  for (const fn of program.functions ?? []) {
    functions.set(fn.name, functions.has(fn.name) ? undefined : fn);
  }
  walk(program, (item) => {
    if (item.kind === 'Declaration') {
      functions.delete(item.name);
    }
    for (const param of item.parameters ?? item.mainParameters ?? []) {
      functions.delete(param.name);
    }
  });
  return (call) => {
    const fn = functions.get(call.callee);
    return (
      fn && fn.parameters.length === call.arguments.length && returnsInt(fn)
    );
  };
}

function intSize(item, calls) {
  if (item.kind !== 'SizeOf') {
    return false;
  }
  const { operand } = item;
  return (
    (operand.kind === 'Name' && operand.name === 'int') ||
    (operand.kind === 'Call' && calls(operand))
  );
}

// Default C++ streams display booleans as 0 or 1. Comparing the sizes of
// identical types needs neither an ABI width nor evaluation of the operands.
function printed(item, calls) {
  if (item.kind === 'Interpolation') {
    return inheritOrigin(
      { ...item, parts: item.parts.map((part) => printed(part, calls)) },
      item
    );
  }
  if (
    item.kind === 'Binary' &&
    ['equal', 'notEqual'].includes(item.operator) &&
    intSize(item.left, calls) &&
    intSize(item.right, calls)
  ) {
    return inheritOrigin(
      node('Number', {
        type: 'integer',
        value: Number(item.operator === 'equal'),
      }),
      item
    );
  }
  return item;
}

function sizeType(item, imported) {
  return (
    item.type === 'source:std :: string :: size_type' ||
    (imported && item.type === 'source:string :: size_type')
  );
}

// Only erase the unsigned type of immutable byte counts. A general unsigned
// initializer could depend on wraparound at an implementation-specific width.
function byteCount(item, imported) {
  if (item?.kind === 'Binary' && item.operator === 'multiply') {
    return (
      [item.left, item.right].some(
        (x) => x.kind === 'Number' && x.value === 1
      ) && [item.left, item.right].some((x) => byteCount(x, imported))
    );
  }
  return (
    item?.kind === 'TextUtf8Length' ||
    (item?.kind === 'Name' && sizeType(item, imported))
  );
}

export function lowerCppSizes(program, to) {
  if (to === 'cpp' || !program.imports?.length) {
    return program;
  }
  const strings = program.imports.includes('#include <string>');
  const streams = program.imports.includes('#include <iostream>');
  if (!strings && !streams) {
    return program;
  }
  const imported =
    program.imports.includes('using std::string') ||
    program.imports.includes('using namespace std');
  let relevant = false;
  walk(program, (item) => {
    relevant ||= item.kind === 'SizeOf' || sizeType(item, imported);
  });
  if (!relevant) {
    return program;
  }
  const calls = intCalls(program);
  let safe = strings;
  let counts = false;
  const lowered = rewrite(program, (item) => {
    if (strings && item.kind === 'SizeOf' && item.operand.kind === 'Name') {
      const { name } = item.operand;
      if (
        name === 'std::string::value_type' ||
        (imported && name === 'string::value_type')
      ) {
        return node('Number', { type: 'integer', value: 1 });
      }
    }
    if (streams && item.kind === 'Print') {
      item.value = printed(item.value, calls);
    }
    if (item.kind === 'Declaration' && sizeType(item, imported)) {
      counts = true;
      safe &&= !item.mutable && byteCount(item.value, imported);
    }
    return item;
  });
  return safe && counts
    ? rewrite(lowered, (item) =>
        sizeType(item, imported) ? { ...item, type: 'integer' } : item
      )
    : lowered;
}
