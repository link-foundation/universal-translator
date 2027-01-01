import { arrayValue } from './array-spellings.js';
import {
  boundedGrowth,
  localGrowth,
  usesFixedAppendStorage,
} from './c-array-growth.js';
import { name, node, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { splitVersion } from './versions.js';
import { isArrayValue } from './arrays.js';
import { librarySpellings } from '../meta/ontology.js';
import { declaredNames } from '../meta/names.js';

const methodOf = (language) =>
  librarySpellings(
    'library-array-append',
    ['go', 'r', 'elixir', 'php', 'perl', 'lua', 'julia'].includes(language)
      ? 'call'
      : 'method',
    language
  )[0];

export const supportsArrayGrowth = (target) =>
  target === 'rocq' || Boolean(methodOf(splitVersion(target).id));

const emptyRustVec = (value) =>
  value?.kind === 'Call' &&
  value.callee === 'Vec::new' &&
  value.arguments.length === 0;

const arrayType = (type) => type === 'array' || type?.startsWith('array<');

function arrayReceiver({ value, type }, rust) {
  // These operations create growable lists, including Vec<String> in Rust.
  if (
    ['ReadFileBytes', 'ReadFileLines', 'ListDirectory'].includes(value?.kind)
  ) {
    return true;
  }
  if (value?.growable === false) {
    return false;
  }
  return rust
    ? value?.growable === true || emptyRustVec(value)
    : isArrayValue(value) || arrayType(type);
}

// Growth is recognized before type inference. A return must either have
// a slice signature or consistently produce a list. Restrict local names
// to one direct declaration, with no shadowing or reassignment.
function returnsArray(fn, language) {
  if (language === 'go') {
    return arrayType(fn.returnType);
  }
  if (fn.body.statements.at(-1)?.kind !== 'Return') {
    return false;
  }
  const rust = language === 'rust';
  const locals = new Set();
  const written = new Set(fn.parameters.map((p) => p.name));
  const results = [];
  for (const statement of fn.body.statements) {
    if (statement.kind === 'Declaration' && arrayReceiver(statement, rust)) {
      locals.add(statement.name);
    }
  }
  walk(fn.body, (item) => {
    if (item.kind === 'Return') {
      results.push(item.value);
    }
    if (
      (item.kind === 'Assignment' &&
        !(
          ['r', 'elixir'].includes(language) &&
          rebindsArray(item, methodOf(language))
        )) ||
      (written.has(item.name) && item.kind === 'Declaration')
    ) {
      locals.delete(item.name);
    }
    if (item.kind === 'Declaration') {
      written.add(item.name);
    }
  });
  return (
    results.length > 0 &&
    results.every((value) =>
      value?.kind === 'Name'
        ? locals.has(value.name)
        : arrayReceiver({ value }, rust)
    )
  );
}

function arrayFunctions(program, language) {
  const functions = new Map();
  const seen = new Set();
  for (const fn of program.functions ?? []) {
    if (fn.kind !== 'Function' || !fn.body?.statements) {
      continue;
    }
    if (seen.has(fn.name)) {
      functions.delete(fn.name);
    } else if (returnsArray(fn, language)) {
      functions.set(fn.name, fn.parameters.length);
    }
    seen.add(fn.name);
  }
  if (functions.size) {
    walk(program, (item) => {
      if (['Declaration', 'Assignment'].includes(item.kind)) {
        functions.delete(item.name);
      }
      if (item.kind === 'Function' || item.kind === 'BlockLambda') {
        for (const parameter of item.parameters) {
          functions.delete(parameter.name ?? parameter);
        }
      }
    });
  }
  return functions;
}

function bindReceiver(nonArrays, binding, nonArray) {
  if (nonArray) {
    nonArrays.add(binding);
  } else {
    nonArrays.delete(binding);
  }
}

// Go, R and Elixir return the updated sequence. Only rebinding the original
// receiver represents the same operation as an in-place append.
function rebindsArray(current, method) {
  const call = current.value;
  return (
    current.kind === 'Assignment' &&
    current.operator === '=' &&
    call?.kind === 'Call' &&
    call.callee === method &&
    (method === 'List.insert_at'
      ? call.arguments.length === 3 &&
        call.arguments[1].kind === 'Number' &&
        call.arguments[1].type !== 'real' &&
        call.arguments[1].value === -1
      : call.arguments.length === 2) &&
    call.arguments[0].kind === 'Name' &&
    call.arguments[0].name === current.name
  );
}

function recognizeSlice(current, method, nonArrays) {
  const call = current.value;
  if (
    rebindsArray(current, method) &&
    !nonArrays.has(current.name) &&
    !nonArrays.has(method)
  ) {
    return node('ArrayAppend', {
      array: name(current.name),
      value: call.arguments.at(-1),
      sourceMember: method,
    });
  }
  return current;
}

// Only consume statement calls. Lua's three-argument form inserts at a position.
function recognizePush(current, call, method, nonArrays, language) {
  const [array, value] = call.arguments;
  if (
    current.kind === 'Evaluate' &&
    (language !== 'perl' || call.perlArrayReference) &&
    call.callee === method &&
    call.arguments.length === 2 &&
    array.kind === 'Name' &&
    !nonArrays.has(array.name)
  ) {
    return node('ArrayAppend', { array, value, sourceMember: method });
  }
  return current;
}

// Blood and Kova push take ownership. Only a zero-argument clone of
// a plain local in the argument of a recognized push is a value copy.
function appendedValue(language, value) {
  if (
    ['blood', 'kova'].includes(language) &&
    value.kind === 'Call' &&
    !value.arguments.length &&
    /^[\p{L}_][\p{L}\p{N}_]*\.clone$/u.test(value.callee)
  ) {
    return inheritOrigin(name(value.callee.slice(0, -6)), value);
  }
  return value;
}

export function recognizeArrayGrowth(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  if (['lean', 'pascal', 'zig'].includes(language)) {
    return localGrowth(program, language, true);
  }
  if (usesFixedAppendStorage(language)) {
    const raised = localGrowth(program, language, true);
    return boundedGrowth(raised, true, {
      checkedIndices: language === 'java' || language === 'kotlin',
      untyped: ['kotlin', 'vb', 'fortran', 'matlab', 'gml'].includes(language),
    });
  }
  // Read legacy Dart output with preallocated storage as well as List.add.
  if (language === 'dart') {
    program = boundedGrowth(program, true, { untyped: true });
  }
  const method = language && methodOf(language);
  if (!method) {
    return program;
  }
  const rust = language === 'rust';
  const producers = arrayFunctions(program, language);
  const slice = ['go', 'r', 'elixir'].includes(language);
  const procedural = ['php', 'perl', 'lua', 'julia'].includes(language);
  const binding = { lua: 'table', julia: method }[language];
  if (binding && declaredNames(program).has(binding)) {
    return program;
  }
  if (
    (slice || procedural) &&
    program.functions?.some((fn) => fn.name === method)
  ) {
    return program;
  }
  const isReceiver = (source, nonArrays) => {
    const { value } = source;
    if (
      ((rust && source.rustClone) || language === 'dart') &&
      value?.kind === 'Name'
    ) {
      return !nonArrays.has(value.name);
    }
    return (
      arrayReceiver(source, rust) ||
      (value?.kind === 'Call' &&
        producers.get(value.callee) === value.arguments.length)
    );
  };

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
        bindReceiver(
          local,
          parameter,
          (type || language === 'dart') && !arrayType(type)
        );
      }
    }
    if (source.kind === 'BlockLambda') {
      source.parameters.forEach((parameter) =>
        bindReceiver(local, parameter, language === 'dart')
      );
    }
    const current = Object.fromEntries(
      Object.entries(source).map(([field, value]) => [
        field,
        visit(value, local),
      ])
    );
    if (
      source.kind === 'Declaration' ||
      (language === 'dart' && source.kind === 'Assignment')
    ) {
      bindReceiver(nonArrays, source.name, !isReceiver(source, nonArrays));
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
      value: appendedValue(language, call.arguments[0]),
      sourceMember: call.sourceMember ?? call.callee,
    });
  };

  return visit(program, initialNonArrays(program, language, method));
}

function initialNonArrays(program, language, method) {
  const nonArrays = new Set();
  // Dart sets and stream sinks also expose add. Require a list binding
  // before accepting an append, including for aliases in fragments.
  if (language === 'dart') {
    walk(program, (item) => {
      if (item.kind === 'Name') {
        nonArrays.add(item.name);
      }
      if (item.kind === 'Call' && item.callee.endsWith(`.${method}`)) {
        nonArrays.add(item.callee.slice(0, -method.length - 1));
      }
    });
  }
  return nonArrays;
}

export function writeArrayAppend(emitter, { array, value }) {
  const receiver = emitter.expression(array);
  let element = arrayValue(emitter, value, array.type);
  if (
    ['blood', 'kova'].includes(emitter.id) &&
    array.type === 'array<text>' &&
    ['Name', 'Index'].includes(value.kind)
  ) {
    element += '.clone()';
  }
  if (emitter.id === 'r') {
    return `${receiver} <- ${methodOf(emitter.id)}(${receiver}, ${element})`;
  }
  if (emitter.id === 'elixir') {
    return `${receiver} = ${methodOf(emitter.id)}(${receiver}, -1, ${element})`;
  }
  if (emitter.id === 'go') {
    return `${receiver} = ${methodOf(emitter.id)}(${receiver}, ${element})`;
  }
  if (emitter.id === 'perl') {
    return `${methodOf(emitter.id)}(@{${receiver}}, ${element})${emitter.terminator()}`;
  }
  if (['php', 'lua', 'julia'].includes(emitter.id)) {
    return `${methodOf(emitter.id)}(${receiver}, ${element})${emitter.terminator()}`;
  }
  const access = emitter.id === 'kova' ? '->' : '.';
  return `${receiver}${access}${methodOf(emitter.id)}(${element})${emitter.terminator()}`;
}
