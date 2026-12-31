// C and Objective-C use the same typed expressions and stdio ABI. Use the
// portable library headers and the repository's audited storage routines.
import grow from '../../../data/runtime/c-array-grow.json' with { type: 'json' };
import storage from '../../../data/runtime/c-array.json' with { type: 'json' };
import results from '../../../data/runtime/c-array-results.json' with { type: 'json' };
import replace from '../../../data/runtime/c-array-replace.json' with { type: 'json' };
import strings from '../../../data/runtime/text-building.json' with { type: 'json' };
import reals from '../../../data/runtime/real-printing.json' with { type: 'json' };
import { files } from './recipe-operations.mjs';
import { braceLines, range } from './recipe-range.mjs';

const scalar = {
  String: 'const char *',
  boolean: 'bool',
  int: 'int',
  long: 'long long',
  double: 'double',
};
const element = (type) => scalar[type.slice(0, -2)];
const routine = (lines) => lines.join('\n').replaceAll('$HEAP$', 'ut_heap');
const isFunction = (key) =>
  key === 'function' || key === 'function-without-parameters';

// Give array-producing arguments a single evaluation and a stable length.
export function cArguments(rows, types) {
  const nested = new Set();
  for (const [, key, { value }] of rows) {
    if (
      !['return-value', 'declare', 'assign'].includes(key) ||
      value[0] !== 'call'
    ) {
      continue;
    }
    for (const term of value[1].arguments[1]) {
      const [kind, data] = term;
      if (kind === 'call' && types(term)?.endsWith('[]')) {
        nested.add(data);
      }
      if (kind === 'array' && data.elements[1].some(([k]) => k === 'call')) {
        nested.add(data);
      }
    }
  }
  return (_, data) => nested.has(data);
}

// A returned parameter belongs to the caller. Keep aliases pointing to
// this buffer and pass its original count through later calls.
function borrowedResults(rows) {
  const borrowed = new Set();
  let current;
  for (const [, key, a] of rows) {
    if (isFunction(key)) {
      current = a;
    }
    if (
      key === 'return-value' &&
      a.value[0] === 'name' &&
      current.parameters?.[1].some((p) => p[1] === a.value[1])
    ) {
      borrowed.add(current.name[1]);
    }
  }
  return borrowed;
}

function arrayAssignments(rows) {
  const borrowed = borrowedResults(rows);
  const reassigned = new Set();
  const replacing = new Set();
  for (const [, key, a] of rows) {
    if (key !== 'assign') {
      continue;
    }
    reassigned.add(a.name[1]);
    if (a.value[0] === 'call' && !borrowed.has(a.value[1].callee[1])) {
      replacing.add(a.name[1]);
    }
  }
  return { borrowed, reassigned, replacing };
}

function bufferPrelude({
  wideBytes,
  counted,
  padded,
  producer,
  growing,
  replaces,
  factory,
}) {
  const header = [];
  if (counted || padded) {
    header.push(
      '/* Arrays carry their logical lengths. */',
      'typedef int ut_array_length;'
    );
  }
  if (padded) {
    header.push('enum { ut_empty_array = 1 };');
  }
  if (wideBytes) {
    header.push('#define UT_WIDE_FILE_BYTES 1');
  }
  if (padded || producer || growing.size) {
    header.push('', routine(storage));
  }
  if (producer || growing.size) {
    header.push(routine(results).replaceAll('$INTEGER$', producer ?? 'int'));
  }
  if (replaces) {
    header.push(routine(replace));
  }
  if (growing.size) {
    header.push(routine(grow));
  }
  if (factory) {
    header.push(factory);
  }
  return header;
}

function growthDeclaration(name, type, term, v) {
  const args = (term[1].elements?.[1] ?? []).map(v);
  if (type === 'String[]') {
    return args.length
      ? `ut_heap_strings(${name}, ${args.join(', ')})`
      : `ut_heap_empty_strings(${name})`;
  }

  const values = args.length
    ? `ut_heap_literal(${args.join(', ')})`
    : 'ut_heap_empty()';
  return `ut_heap_take(${name}, ${values})`;
}

function buffers(rows, wideBytes) {
  const { borrowed, reassigned, replacing } = arrayAssignments(rows);
  const parameters = new Set();
  let returnsParameter;
  let factory;
  const sizes = new Map();
  const allocated = new Set();
  let counted = 0;
  let padded = false;
  const growing = new Set(
    rows
      .filter(([, kind]) => kind === 'array-append')
      .map(([, , a]) => a.array[1])
  );
  const measured = (name) =>
    growing.size ? `ut_heap_length(${name})` : `ut_heap_size(${name})`;
  let producer;
  let replaces = false;

  function scope(name) {
    sizes.clear();
    parameters.clear();
    allocated.clear();
    returnsParameter = borrowed.has(name);
  }
  function parameter(type, name) {
    if (!type.endsWith('[]')) {
      return `${scalar[type]} ${name}`;
    }
    const size = `ut_count${counted++}`;
    sizes.set(name, size);
    parameters.add(name);
    return `${element(type)} ${name}[], ut_array_length ${size}`;
  }
  function length(term, v) {
    if (term[0] === 'array') {
      return String(term[1].elements[1].length);
    }
    const name = v(term);
    return sizes.get(name) ?? `(int) (sizeof ${name} / sizeof ${name}[0])`;
  }
  function allocate(name, term, type, v) {
    const count = v(term.length);
    padded = true;
    sizes.set(name, `(ut_heap_size(${name}) - 1)`);
    allocated.add(name);
    const slot =
      type === 'double[]'
        ? 'real'
        : type === 'String[]'
          ? 'text'
          : type === 'long[]'
            ? 'i64'
            : 'i32';
    const i = `init${name}`;
    return `ut_heap_${slot}(${name}, ${count}, ut_empty_array);\n  for (int ${i} = 0; ${i} < ${count}; ${i}++) {\n    ${name}[${i}] = ${v(term.fill)};\n  }`;
  }
  function declaration(name, type, term, v) {
    if (growing.has(name) && ['array', 'new-array'].includes(term[0])) {
      sizes.set(name, measured(name));
      allocated.add(name);
      if (type !== 'String[]') {
        producer = element(type);
      }
      return growthDeclaration(name, type, term, v);
    }
    if (term[0] === 'array') {
      return `${element(type)} ${name}[] = {${term[1].elements[1].map(v).join(', ')}}`;
    }
    if (term[0] === 'name') {
      const count = length(term, v);
      // Borrow only the original parameter. Later producer calls adopt
      // their own result and may return a different logical length.
      if (replacing.has(name) && parameters.has(v(term))) {
        sizes.set(name, measured(name));
        replaces = true;
        return `ut_heap_borrow(${name}, ${v(term)}, ${count})`;
      }
      sizes.set(name, count);
      return `${element(type)}* ${name} = ${v(term)}`;
    }
    if (term[0] === 'new-array') {
      if (!reassigned.has(name)) {
        return allocate(name, term[1], type, v);
      }
      // Only an owning result may be replaced while the old array is live.
      const init = allocate(
        'items',
        { ...term[1], length: ['name', 'count'] },
        type,
        ([, id]) => id
      );
      factory = `ut_heap_result newValues(int count) {\n  ${init}\n  return ut_heap_from_heap(items);\n}`;
      producer = element(type);
      sizes.set(name, measured(name));
      allocated.add(name);
      return `ut_heap_take(${name}, newValues(${v(term[1].length)}))`;
    }
    if (term[0] === 'call' && term[1].callee[1] !== 'scalar-characters') {
      producer = element(type);
      sizes.set(name, measured(name));
      allocated.add(name);
      return `ut_heap_take(${name}, ${v(term)})`;
    }
    sizes.set(name, `ut_file_length(${name})`);
    return `${type === 'String[]' ? 'ut_file_lines' : 'ut_file_bytes'} ${name} = ${v(term)}`;
  }
  function result(type, term, v) {
    if (returnsParameter) {
      return v(term);
    }
    producer = element(type);
    if (term[0] === 'name') {
      const id = v(term);
      return `ut_heap_from_${allocated.has(id) ? 'heap' : 'array'}(${id})`;
    }
    if (term[0] === 'array') {
      const entries = term[1].elements[1];
      return entries.length
        ? `ut_heap_literal(${entries.map(v).join(', ')})`
        : 'ut_heap_empty()';
    }
    return v(term);
  }
  function assign(id, term, v) {
    if (term[0] === 'call' && borrowed.has(term[1].callee[1])) {
      return `${id} = ${v(term)}`;
    }
    replaces = true;
    return `ut_heap_replace(${id}, ${v(term)})`;
  }

  return {
    allocated,
    scope,
    borrowed,
    length,
    parameter,
    declaration,
    assign,
    result,
    prelude: () =>
      bufferPrelude({
        wideBytes,
        counted,
        padded,
        producer,
        growing,
        replaces,
        factory,
      }),
  };
}

function formats(helpers, types, v) {
  function formatted(term) {
    const type = types(term);
    const source = v(term);
    if (term[0] === 'file-size' || (term[0] === 'length' && type === 'long')) {
      return ['%lld', `(long long) (${source})`];
    }
    if (type === 'double') {
      helpers.set('real', reals.c.replaceAll('$TEXT$', 'ut_real_text'));
      return ['%s', `ut_real_text(${source}).text`];
    }
    if (type === 'boolean') {
      helpers.set('text', strings.c.replaceAll('$TEXT$', 'ut_text'));
      return ['%s', `ut_text_bool(${source})`];
    }
    return [{ String: '%s', long: '%lld' }[type] ?? '%d', source];
  }
  function format(terms, print = false, newline = false) {
    const parts = terms.map(formatted);
    const spec =
      parts.map(([field]) => field).join('') + (newline ? '\\n' : '');
    if (!print) {
      helpers.set('text', strings.c.replaceAll('$TEXT$', 'ut_text'));
    }
    return `${print ? 'printf' : 'ut_text'}("${spec}", ${parts.map(([, source]) => source).join(', ')})`;
  }
  return format;
}

export function cProgram(
  { statements: rows, prototypes, argumentsUsed },
  language,
  expressions,
  wideBytes
) {
  const arrays = buffers(rows, wideBytes);
  const library = (name) =>
    language === 'c'
      ? name
      : name.replace(/_([a-z])/gu, (_, ch) => ch.toUpperCase());
  const { types, value: v, helpers } = expressions(expression);
  const format = formats(helpers, types, v);
  function argument(term) {
    return types(term)?.endsWith('[]')
      ? [v(term), arrays.length(term, v)]
      : [v(term)];
  }
  function expression([kind, a]) {
    if (kind === 'join' || (kind === 'add' && types(a.left) === 'String')) {
      return format([a.left, a.right]);
    }
    if (kind === 'format-text') {
      return format([a.value]);
    }
    if (kind === 'length') {
      return arrays.length(a.array, v);
    }
    if (kind === 'array') {
      const items = a.elements[1];
      const type = element(types(['array', a]));
      return `(${type}[]){${items.length ? items.map(v).join(', ') : '0'}}`;
    }
    if (kind === 'call' && /^var[0-9]+$/u.test(a.callee[1])) {
      return `${v(a.callee)}(${a.arguments[1].flatMap(argument).join(', ')})`;
    }
    if (files.has(kind) || kind === 'process-arguments') {
      const fn =
        kind === 'write-file-bytes' &&
        arrays.allocated.has(Object.values(a)[1][1])
          ? 'ut_heap_write'
          : kind === 'process-arguments'
            ? 'process_arguments'
            : library(kind.replaceAll('-', '_'));
      return `${fn}(${Object.values(a).map(v).join(', ')})`;
    }
  }
  function signature(a) {
    arrays.scope(a.name[1]);
    const type = types(a.name);
    const params = (a.parameters?.[1] ?? []).map((p) =>
      arrays.parameter(types(p), v(p))
    );
    const returns = type?.endsWith('[]')
      ? arrays.borrowed.has(a.name[1])
        ? `${element(type)}*`
        : 'ut_heap_result'
      : (scalar[type] ?? 'void');
    return `${returns} ${v(a.name)}(${params.join(', ') || 'void'})`;
  }
  function heading(key, a) {
    if (isFunction(key)) {
      return signature(a);
    }
    if (key === 'if' || key === 'while') {
      const value = v(a.condition);
      return `${key} ${a.condition[0] === 'equal' ? value : `(${value})`}`;
    }
    if (key === 'else') {
      return 'else';
    }
    if (key === 'for' || key === 'for-stepped') {
      return range(a, v, types(a.variable) === 'long' ? 'long long ' : 'int ');
    }
  }
  function output(type, term, line) {
    if (type === 'String') {
      return `${library(line ? 'print_line' : 'write_text')}(${v(term)})`;
    }
    return format([term], true, line);
  }
  function statement(key, a) {
    const type = a.value && types(a.value);
    switch (key) {
      case 'declare':
        if (type.endsWith('[]')) {
          return arrays.declaration(v(a.name), type, a.value, v);
        }
        return `${scalar[type]} ${v(a.name)} = ${v(a.value)}`;
      case 'assign':
        if (type.endsWith('[]')) {
          return arrays.assign(v(a.name), a.value, v);
        }
        return `${v(a.name)} = ${v(a.value)}`;
      case 'array-append':
        return `ut_heap_push(${v(a.array)}, ${v(a.value)})`;
      case 'set-element':
        return `${v(a.name)}[${v(a.index)}] = ${v(a.value)}`;
      case 'evaluate':
        return v(a.expression);
      case 'break-loop':
        return 'break';
      case 'return-value':
        return `return ${
          type.endsWith('[]') ? arrays.result(type, a.value, v) : v(a.value)
        }`;
      case 'print-line':
      case 'print':
        return output(type, a.value, key === 'print-line');
      default:
        throw Error(`Unsupported statement ${key}`);
    }
  }
  const start = rows.findIndex(([depth, key]) => !depth && !isFunction(key));
  const render = (part) => braceLines(part, v, heading, statement);
  const declarations = prototypes.map((a) => `${signature(a)};`);
  const methods = render(rows.slice(0, start));
  arrays.scope();
  const body = render(rows.slice(start));
  const directive = language === 'c' ? '#include' : '#import';
  const text =
    helpers.has('text') ||
    [...helpers.values()].some((body) => body.includes('@TEXT@'));
  helpers.delete('text');
  return [
    ...arrays.prelude(),
    directive +
      (language === 'c' ? ' "common_library.h"' : ' "CommonLibrary.h"'),
    ...['stdbool', 'stdio', 'stdarg', 'stdlib', 'stdint', 'math', 'string'].map(
      (h) => `${h === 'stdarg' ? '#include' : directive} <${h}.h>`
    ),
    ...(text ? [strings.c.replaceAll('$TEXT$', 'ut_text')] : []),
    ...[...helpers.values()].map((body) =>
      body.replaceAll('@TEXT@', 'ut_text')
    ),
    ...declarations,
    ...methods,
    argumentsUsed
      ? 'int main(int utNativeCount, char **utNativeArgs) {'
      : 'int main(void) {',
    ...(argumentsUsed
      ? ['  ut_set_process_arguments(utNativeCount, utNativeArgs);']
      : []),
    ...body.map((line) => `  ${line}`),
    '  return 0;',
    '}',
    '',
  ].join('\n');
}
