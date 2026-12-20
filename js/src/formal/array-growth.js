import { arrayValue } from './array-spellings.js';
import { boundedGrowth, usesFixedAppendStorage } from './c-array-growth.js';
import { name, node } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { splitVersion } from './versions.js';
import { isArrayValue } from './arrays.js';
import { librarySpellings } from '../meta/ontology.js';

const methodOf = (language) =>
  librarySpellings(
    'library-array-append',
    ['go', 'php', 'perl'].includes(language) ? 'call' : 'method',
    language
  )[0];

export const supportsArrayGrowth = (target) =>
  Boolean(methodOf(splitVersion(target).id));

const emptyRustVec = (value) =>
  value?.kind === 'Call' &&
  value.callee === 'Vec::new' &&
  value.arguments.length === 0;

const arrayType = (type) => type === 'array' || type?.startsWith('array<');

function arrayReceiver({ value, type }, rust) {
  // Both operations create growable lists, including Vec<String> in Rust.
  if (['ReadFileLines', 'ListDirectory'].includes(value?.kind)) {
    return true;
  }
  return rust
    ? value?.growable === true || emptyRustVec(value)
    : isArrayValue(value) || arrayType(type);
}

function bindReceiver(nonArrays, binding, nonArray) {
  if (nonArray) {
    nonArrays.add(binding);
  } else {
    nonArrays.delete(binding);
  }
}

// Go's append returns a new slice header. Only rebinding the same
// slice represents the in-place operation shared by the other readers.
function recognizeSlice(current, method, nonArrays) {
  const call = current.value;
  if (
    current.kind === 'Assignment' &&
    current.operator === '=' &&
    call?.kind === 'Call' &&
    call.callee === method &&
    call.arguments.length === 2 &&
    call.arguments[0].kind === 'Name' &&
    call.arguments[0].name === current.name &&
    !nonArrays.has(current.name) &&
    !nonArrays.has(method)
  ) {
    return node('ArrayAppend', {
      array: name(current.name),
      value: call.arguments[1],
      sourceMember: method,
    });
  }
  return current;
}

// PHP array_push and Perl push return the new count. Only a statement discards it.
function recognizePush(current, call, method, nonArrays, language) {
  const [array, value] = call.arguments;
  if (
    current.kind === 'Evaluate' &&
    (language === 'php' || call.perlArrayReference) &&
    call.callee === method &&
    call.arguments.length === 2 &&
    array.kind === 'Name' &&
    !nonArrays.has(array.name)
  ) {
    return node('ArrayAppend', { array, value, sourceMember: method });
  }
  return current;
}

export function recognizeArrayGrowth(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  if (usesFixedAppendStorage(language)) {
    // Kotlin and Dart declarations can omit both types before inference.
    return boundedGrowth(program, true, {
      untyped: ['kotlin', 'dart'].includes(language),
    });
  }
  const method = language && methodOf(language);
  if (!method) {
    return program;
  }
  const rust = language === 'rust';
  const slice = language === 'go';
  const procedural = language === 'php' || language === 'perl';
  if (
    (slice || procedural) &&
    program.functions?.some((fn) => fn.name === method)
  ) {
    return program;
  }
  // Follow statement order and isolate lexical bindings. An undeclared
  // receiver can belong to the surrounding program of a statement fragment.
  const visit = (source, nonArrays) => {
    if (Array.isArray(source)) {
      return source.map((item) => visit(item, nonArrays));
    }
    if (!source?.kind) {
      return source;
    }
    const local = ['Block', 'Function', 'BlockLambda'].includes(source.kind)
      ? new Set(nonArrays)
      : nonArrays;
    if (source.kind === 'Function') {
      for (const { name: parameter, type } of source.parameters) {
        bindReceiver(local, parameter, type && !arrayType(type));
      }
    }
    if (source.kind === 'BlockLambda') {
      source.parameters.forEach((parameter) => local.delete(parameter));
    }
    const current = Object.fromEntries(
      Object.entries(source).map(([field, value]) => [
        field,
        visit(value, local),
      ])
    );
    if (source.kind === 'Declaration') {
      bindReceiver(nonArrays, source.name, !arrayReceiver(source, rust));
    }
    return inheritOrigin(recognize(current, local), source);
  };

  const recognize = (current, nonArrays) => {
    if (rust && emptyRustVec(current)) {
      return node('ArrayLiteral', { elements: [] });
    }
    delete current.growable;
    if (slice) {
      return recognizeSlice(current, method, nonArrays);
    }
    const call =
      current.kind === 'Evaluate'
        ? current.expression
        : current.kind === 'Return' && current.implicit
          ? current.value
          : undefined;
    if (call?.kind !== 'Call') {
      return current;
    }
    if (procedural) {
      return recognizePush(current, call, method, nonArrays, language);
    }
    if (call.arguments.length !== 1 || !call.callee.endsWith(`.${method}`)) {
      return current;
    }
    const receiver = call.callee.slice(0, -method.length - 1);
    if (
      !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(receiver) ||
      nonArrays.has(receiver)
    ) {
      return current;
    }
    return node('ArrayAppend', {
      array: name(receiver),
      value: call.arguments[0],
      sourceMember: call.sourceMember ?? call.callee,
    });
  };

  return visit(program, new Set());
}

export function writeArrayAppend(emitter, { array, value }) {
  const receiver = emitter.expression(array);
  const element = arrayValue(emitter, value, array.type);
  if (emitter.id === 'go') {
    return `${receiver} = ${methodOf(emitter.id)}(${receiver}, ${element})`;
  }
  if (emitter.id === 'perl') {
    return `${methodOf(emitter.id)}(@{${receiver}}, ${element})${emitter.terminator()}`;
  }
  if (emitter.id === 'php') {
    return `${methodOf(emitter.id)}(${receiver}, ${element})${emitter.terminator()}`;
  }
  return `${receiver}.${methodOf(emitter.id)}(${element})${emitter.terminator()}`;
}
