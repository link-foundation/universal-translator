import { number, text } from '../meta/tree.js';
import { partsToValue } from './print-rules.js';
import {
  inheritOrigin,
  combineOrigins,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';

// The array type carries the extent at each level. Keep only explicitly
// initialized elements, even for a very large value-initialized tail.
function shape(type) {
  const parts = type.replace(/^source:(?:const )?/u, '').split(' ');
  const extents = [];
  let start = 0;
  let end = parts.length;
  while (parts.slice(start, start + 4).join(' ') === 'std :: array <') {
    const n = parts[end - 2];
    if (
      parts[end - 1] !== '>' ||
      parts[end - 3] !== ',' ||
      !/^(?:0|[1-9][0-9]*)$/u.test(n) ||
      !Number.isSafeInteger(Number(n))
    ) {
      return undefined;
    }
    extents.push(Number(n));
    start += 4;
    end -= 3;
  }
  const scalar = parts.slice(start, end).join(' ');
  if (!extents.length || !['int', 'std :: string'].includes(scalar)) {
    return undefined;
  }
  return { extents, scalar };
}

function integer(value) {
  return (
    value?.kind === 'Number' &&
    value.type === 'integer' &&
    Number.isSafeInteger(value.value)
  );
}

function initialize(type, value, depth = 0) {
  if (depth === type.extents.length) {
    if (type.scalar === 'int') {
      return integer(value) && Math.abs(value.value) <= 32767
        ? value
        : undefined;
    }
    return value.kind === 'Text' && !value.value.includes('\0')
      ? value
      : undefined;
  }
  if (value.kind !== 'CppInitializerList') {
    return undefined;
  }
  let items = value.elements;
  // One extra brace pair encloses the aggregate's underlying C array.
  if (items.length === 1 && items[0].kind === 'CppInitializerList') {
    items = items[0].elements;
  }
  if (items.length > type.extents[depth]) {
    return undefined;
  }
  const elements = items.map((v) => initialize(type, v, depth + 1));
  return elements.includes(undefined) ? undefined : elements;
}

function read(item, arrays) {
  if (item.kind === 'Name') {
    const array = arrays.get(item.name);
    if (array) {
      array.used = true;
      return { ...array, depth: 0 };
    }
    return undefined;
  }
  if (item.kind !== 'Index' && item.kind !== 'Call') {
    return undefined;
  }
  const [receiver, index, ...extra] =
    item.kind === 'Index' ? [item.array, item.index] : item.arguments;
  if (!receiver || extra.length) {
    return undefined;
  }
  const array = read(receiver, arrays);
  if (!array?.extents) {
    return undefined;
  }
  return project(array, item, index);
}

function project(array, item, index) {
  const { extents, scalar, depth, elements } = array;
  const size = extents[depth];
  if (item.callee === '.size' && !index) {
    return number(size);
  }
  if (
    (item.kind !== 'Index' && item.callee !== '.at') ||
    !integer(index) ||
    index.value < 0 ||
    index.value >= size
  ) {
    return undefined;
  }
  const value = elements?.[index.value];
  if (depth + 1 === extents.length) {
    return value ?? (scalar === 'int' ? number(0) : text(''));
  }
  return { extents, scalar, depth: depth + 1, elements: value };
}

// Only consume a closed series of reads. size_t values here are printed
// directly so no signed arithmetic, alias or implicit conversion is lost.
function output(expression, arrays, to) {
  const values = [];
  const parts =
    expression.kind === 'Interpolation' ? expression.parts : [expression];
  for (const part of parts) {
    const value =
      part.kind === 'Text' || integer(part) ? part : read(part, arrays);
    if (!value?.kind) {
      return undefined;
    }
    // Bash loses placeholder boundaries when expanding constant fields.
    const field =
      to === 'bash' && value.kind === 'Number'
        ? text(String(value.value))
        : value;
    values.push(
      inheritOrigin(
        { ...field, type: field.kind === 'Text' ? 'text' : 'integer' },
        part
      )
    );
  }
  return values;
}

// A stream reader can only recover the line boundary. Each field here
// is a proven literal. No action or read can intervene between writes.
function lines(statements) {
  const result = [];
  let fields = [];
  let origins = [];
  function flush(newline) {
    if (!origins.length) {
      return;
    }
    const value = partsToValue(fields);
    value.type ??= 'text';
    const origin = combineOrigins(origins);
    result.push(
      withOrigin(
        { kind: 'Print', value: withOrigin(value, origin), newline },
        origin
      )
    );
    origins = [];
    fields = [];
  }
  for (const item of statements) {
    if (item.kind !== 'Print') {
      flush(false);
      result.push(item);
    } else {
      for (const part of item.parts) {
        fields.push(part);
      }
      origins.push(sourceOrigin(item));
      if (item.newline) {
        flush(true);
      }
    }
  }
  flush(false);
  return result;
}

export function lowerCppFixedArrays(program, to) {
  if (
    to === 'cpp' ||
    !program.imports?.includes('#include <array>') ||
    !program.main
  ) {
    return program;
  }
  return lowerReads(program, to);
}

function lowerReads(program, to) {
  const arrays = new Map();
  const statements = [];
  for (const item of program.main.statements) {
    if (
      item.kind === 'Declaration' &&
      item.cppFixedArray &&
      item.value &&
      item.cppFileOrder === undefined
    ) {
      const type = shape(item.type);
      const elements = type && initialize(type, item.value);
      if (!elements || arrays.has(item.name)) {
        return program;
      }
      arrays.set(item.name, { ...type, elements });
    } else if (item.kind === 'Print') {
      const value = output(item.value, arrays, to);
      if (!value) {
        return program;
      }
      statements.push(
        inheritOrigin(
          { kind: item.kind, parts: value, newline: item.newline },
          item
        )
      );
    } else if (['Blank', 'Comment'].includes(item.kind)) {
      statements.push(item);
    } else {
      return program;
    }
  }
  if (!arrays.size || [...arrays.values()].some((array) => !array.used)) {
    return program;
  }
  const main = inheritOrigin(
    { ...program.main, statements: lines(statements) },
    program.main
  );
  return inheritOrigin({ ...program, main }, program);
}
