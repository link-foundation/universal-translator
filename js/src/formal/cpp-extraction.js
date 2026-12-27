// Formatted extraction in the classic locale. Keep a single lookahead byte
// across fields. Only consume it past a decimal when no later read exists.
import { neutralName } from '../meta/names.js';
import { streamOperation } from '../meta/stream-operations.js';
import { runtimeOperation } from '../meta/runtime-operations.js';
import { block, node } from '../meta/tree.js';
import { isNaturalTarget } from '../meta/ontology.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
import { supportsRuntimeOperation } from './runtime-operations.js';

const encoder = new globalThis.TextEncoder();

function integerLocal(item) {
  if (
    item.type !== 'integer' ||
    item.value?.kind !== 'Number' ||
    item.value.value !== 0
  ) {
    return false;
  }
  // Only a signed int has the range of the default 32-bit profile.
  const origin = sourceOrigin(item);
  const span = origin?.spans[0];
  if (!span) {
    return false;
  }
  const source = new globalThis.TextDecoder().decode(
    encoder.encode(origin.source).subarray(...span)
  );
  return (
    source.split(/[=;]/u, 1)[0].trim().split(/\s+/u).join(' ') ===
    `int ${item.name}`
  );
}

function fields(item) {
  if (item?.kind !== 'Evaluate') {
    return;
  }
  let current = item.expression;
  const names = [];
  while (current.kind === 'Binary' && current.operator === 'rightShift') {
    if (current.right.kind !== 'Name') {
      return;
    }
    names.push(current.right.name);
    current = current.left;
  }
  if (current.kind === 'Name' && current.name === 'std::cin' && names.length) {
    return names.reverse();
  }
}

function byteOutput(value) {
  const number = node('Number', { value, type: 'integer' });
  return node('Evaluate', {
    expression: runtimeOperation('WriteByte', [number]),
  });
}

function outputBytes(part, { words, fresh }, exception) {
  const statements = [];
  if (part.kind === 'Text' && !/[\\\0]/u.test(part.value)) {
    for (const byte of encoder.encode(part.value)) {
      statements.push(byteOutput(byte));
    }
    return statements;
  }
  const terminated =
    exception &&
    part.kind === 'Call' &&
    part.callee === `${exception.name}.what` &&
    !part.arguments.length;
  const word = terminated
    ? exception.message
    : part.kind === 'Name' && part.name;
  if (!words.has(word) || word === exception?.name) {
    return;
  }
  const operation = terminated ? 'write-terminated' : 'write-word';
  return streamOperation(operation, { word, position: fresh('position') })
    .statements;
}

// Keep bytes (including NULs) intact. Only the final numeric field uses a
// text stream, so buffered text cannot get reordered with binary writes.
function output(item, context, exception) {
  const { result } = context;
  const parts =
    item.value.kind === 'Interpolation' ? item.value.parts : [item.value];
  const statements = [];
  let number;
  for (const part of parts) {
    if (number) {
      return;
    }
    if (
      part.kind === 'Name' &&
      part.name === result &&
      exception?.name !== result
    ) {
      number = part;
      continue;
    }
    const bytes = outputBytes(part, context, exception);
    if (!bytes) {
      return;
    }
    for (const byte of bytes) {
      statements.push(byte);
    }
  }
  if (number) {
    statements.push({ ...item, value: number });
  } else if (item.newline) {
    statements.push(byteOutput(10));
  }
  return statements.map((line) => inheritOrigin(line, item));
}

function comparison(item, result) {
  return (
    result &&
    item.kind === 'Binary' &&
    [
      'equal',
      'notEqual',
      'less',
      'lessOrEqual',
      'greater',
      'greaterOrEqual',
    ].includes(item.operator) &&
    [item.left, item.right].every(
      (part) =>
        (part.kind === 'Name' && part.name === result) ||
        (part.kind === 'Number' &&
          part.type === 'integer' &&
          Number.isInteger(part.value) &&
          part.value >= -2147483648 &&
          part.value <= 2147483647)
    )
  );
}

function standardHandler(item) {
  if (
    item.kind !== 'Try' ||
    item.handlers.length !== 1 ||
    item.success ||
    item.finalizer
  ) {
    return;
  }
  const [handler] = item.handlers;
  const [print, ...more] = handler.body.statements;
  if (
    handler.type !== 'source:std :: invalid_argument &' ||
    !handler.name ||
    print?.kind !== 'Print' ||
    more.length
  ) {
    return;
  }
  return handler;
}

function handleGuard(guard, context, handler, print) {
  if (
    guard.kind !== 'If' ||
    guard.otherwise ||
    !comparison(guard.condition, context.result)
  ) {
    return;
  }
  const [failure, ...extra] = guard.then.statements;
  const call = failure?.value;
  if (
    failure?.kind !== 'Throw' ||
    extra.length ||
    call?.kind !== 'Call' ||
    call.callee !== 'std::invalid_argument' ||
    call.arguments.length !== 1
  ) {
    return;
  }
  const [message] = call.arguments;
  if (message.kind !== 'Name' || !context.words.has(message.name)) {
    return;
  }
  return output(print, context, {
    name: handler.name,
    message: message.name,
  });
}

// Transform a matching catch into the continuation of each guarded throw.
// The handler may only observe the exception through what(). Never route
// uncaught throws, other exception types or a fallible call along this path.
function continuation(items, context) {
  if (items.length !== 1) {
    return;
  }
  const [item] = items;
  if (item.kind === 'Print') {
    return output(item, context);
  }
  const handler = standardHandler(item);
  if (!handler) {
    return;
  }
  const [print] = handler.body.statements;
  const guards = item.body.statements.slice();
  const last = guards.pop();
  if (!guards.length || last?.kind !== 'Print') {
    return;
  }
  let rest = output(last, context);
  for (const guard of guards.reverse()) {
    if (!rest) {
      return;
    }
    const caught = handleGuard(guard, context, handler, print);
    if (!caught) {
      return;
    }
    rest = [
      inheritOrigin(
        { ...guard, then: block(caught), otherwise: block(rest) },
        guard
      ),
    ];
  }
  return rest;
}

function declarations(main) {
  const locals = new Map();
  const words = new Set();
  const statements = [];
  let result;
  for (const item of main.statements) {
    if (
      item.kind !== 'Declaration' ||
      locals.has(item.name) ||
      item.cppFileOrder !== undefined
    ) {
      break;
    }
    locals.set(item.name, item);
    if (
      item.type === 'text' &&
      item.value?.kind === 'Text' &&
      !item.value.value
    ) {
      words.add(item.name);
      const value = node('ArrayLiteral', { type: 'array', elements: [] });
      statements.push(
        inheritOrigin(
          { ...item, type: 'array', value, elementsAssigned: true },
          item
        )
      );
    } else if (!result && integerLocal(item)) {
      result = item.name;
      statements.push(inheritOrigin({ ...item, mutable: true }, item));
    } else {
      return;
    }
  }
  return { locals, words, statements, result };
}

function extraction(main) {
  const inputs = declarations(main);
  if (!inputs) {
    return;
  }
  const { locals, words, statements, result } = inputs;
  const read = main.statements[locals.size];
  const names = fields(read);
  if (
    !names ||
    names.length !== locals.size ||
    new Set(names).size !== names.length ||
    names.some((name) => !locals.has(name)) ||
    (result && names.at(-1) !== result)
  ) {
    return;
  }
  const used = new Set([...locals.keys()].map(neutralName));
  function fresh(base) {
    let name = base;
    for (let suffix = 2; used.has(neutralName(name)); suffix++) {
      name = base + suffix;
    }
    used.add(neutralName(name));
    return name;
  }
  const byte = fresh('octet');
  const sequence = [streamOperation('start', { byte })];
  for (const name of names) {
    sequence.push(streamOperation('skip-space', { byte }));
    if (name === result) {
      sequence.push(
        ...streamOperation('read-signed-32', {
          byte,
          result,
          negative: fresh('negative'),
        }).statements
      );
    } else {
      sequence.push(streamOperation('read-word', { byte, word: name }));
    }
  }
  const tail = continuation(main.statements.slice(locals.size + 1), {
    words,
    result,
    fresh,
  });
  if (!tail) {
    return;
  }
  statements.push(
    ...sequence.map((line) => inheritOrigin(line, read)),
    ...tail
  );
  return inheritOrigin({ ...main, statements }, main);
}

export function lowerCppExtraction(program, to) {
  if (
    to === 'cpp' ||
    !program.main ||
    program.functions?.length ||
    program.mainParameters?.length ||
    !program.imports?.includes('#include <iostream>') ||
    !(isNaturalTarget(to) || supportsRuntimeOperation('ReadByte', to))
  ) {
    return program;
  }
  const main = extraction(program.main);
  return main ? inheritOrigin({ ...program, main }, program) : program;
}
