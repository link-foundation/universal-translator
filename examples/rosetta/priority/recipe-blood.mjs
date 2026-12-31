// Blood and Kova adaptations of the controlled rows. Helpers are the checked
// runtime snippets, as in the classic text and array adaptations.
import operations from '../../../data/io-operations.json' with { type: 'json' };
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  encodeLiteral,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { lowerCallbacks } from './recipe-callbacks.mjs';
import { expandSteps } from './typed-braces.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '/',
};
const primitives = new Set([
  'scalar-length',
  'scalar-at',
  'scalar-slice',
  'scalar-compare',
  'scalar-characters',
  'random-below',
  'format-integer-radix',
  'parse-integer-radix',
]);
const io = {
  'read-character': ['ReadCharacter', 'Stdio', 'decode'],
  'read-line': ['ReadLine', 'Stdio', 'decode'],
  ...Object.fromEntries(
    Object.entries(operations)
      .filter(([, op]) => op.parameters[0] === 'path')
      .map(([kind, op]) => [
        op.name,
        [
          kind,
          'Fs',
          ...(['ReadFile', 'ReadFileLines'].includes(kind) ? ['decode'] : []),
        ],
      ])
  ),
  'process-arguments': ['ProcessArguments', 'Env', 'decode'],
};
const isFunction = (k) =>
  k === 'function' || k === 'function-without-parameters';
const escape = (s) => JSON.stringify(s).slice(1, -1).replaceAll('${', '\\${');

// Effects travel through calls, including mutually recursive procedures.
function analyze(rows) {
  const mutable = new Set();
  const effects = new Map([['main', new Set()]]);
  const calls = [];
  let current;
  function scan(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    const [key, a] = Array.isArray(term) ? term : [];
    if (key === 'call' || key === 'call-without-arguments') {
      const target = a.callee[1];
      if (target === 'random-below') {
        current.add('Random');
      } else {
        calls.push([current, target]);
      }
    }
    if (typeof key === 'string' && Object.hasOwn(io, key)) {
      io[key].slice(1).forEach((effect) => current.add(effect));
    }
    Object.values(term).forEach(scan);
  }
  for (const [level, key, a] of rows) {
    if (!level) {
      current = effects.get('main');
    }
    if (isFunction(key)) {
      current = new Set();
      effects.set(id(a.name), current);
    }
    if (key === 'print' || key === 'print-line') {
      current.add('Stdio');
    }
    if (['assign', 'set-element', 'array-append'].includes(key)) {
      mutable.add(id(a.name ?? a.array));
    }
    scan(a);
  }
  let changed;
  do {
    changed = false;
    for (const [caller, callee] of calls) {
      const before = caller.size;
      for (const effect of effects.get(callee) ?? []) {
        caller.add(effect);
      }
      changed ||= before !== caller.size;
    }
  } while (changed);
  return { mutable, effects };
}

const requiresIo = (needs) =>
  [...needs].some((e) => !['Env', 'decode'].includes(e));

function typeSpelling(language) {
  const blood = language === 'blood';
  const scalar = {
    int: 'i64',
    double: 'f64',
    String: blood ? 'str' : 'String',
    boolean: 'bool',
  };
  function spelling(t) {
    if (t?.endsWith('[]')) {
      return `${blood ? 'Vec' : 'List'}<${spelling(t.slice(0, -2))}>`;
    }
    if (!Object.hasOwn(scalar, t)) {
      throw new Error(`Unsupported ${language} type ${t}`);
    }
    return scalar[t];
  }
  return spelling;
}

function filledArray(term, blood, value, spelling, type) {
  const { length, fill } = term[1];
  const size = value(length);
  if (!blood) {
    return `${spelling(type(term))}.filled(usize(${size}), ${value(fill)})`;
  }
  const count = length[0] === 'number' ? size : `(${size}).to_u64()`;
  return `Vec.filled(${count}, ${value(fill)})`;
}

function invocation(blood, effects) {
  return function invoke(fn, args, needs = new Set()) {
    if (blood) {
      return `${fn}(${args.join(', ')})${needs.size ? '?' : ''}`;
    }
    const host = requiresIo(needs);
    if (needs.has('Env')) {
      args.unshift('ut_args');
    }
    if (host) {
      // Kova requires capabilities last in recipe procedures. The checked
      // runtime helpers have their own fixed signatures.
      if (effects.has(fn) || needs.has('Fs') || needs.has('Random')) {
        args.push('io');
      } else {
        args.unshift('io');
      }
    }
    return `${host ? 'try ' : ''}${fn}(${args.join(', ')})`;
  };
}

function expressions(language, name, type, effects, helpers) {
  const blood = language === 'blood';
  const spelling = typeSpelling(language);
  const invoke = invocation(blood, effects);
  function system(key, a) {
    if (!Object.hasOwn(io, key)) {
      throw new Error(`Unsupported ${language} operation ${key}`);
    }
    const [kind, effect] = io[key];
    const fn = `ut_${key.replaceAll('-', '_')}`;
    const body = runtime[language][kind].replaceAll('@NAME@', fn);
    helpers.set(fn, `// Universal Translator I/O operation: ${fn}\n${body}`);
    const args =
      key === 'process-arguments'
        ? [a.includeProgram]
        : operations[kind].parameters.map((param) => a[param]);
    return invoke(fn, args.map(value), new Set([effect]));
  }
  function call(a) {
    const target = a.callee[1];
    const args = (a.arguments?.[1] ?? []).map(value);
    if (primitives.has(target)) {
      const fn = operation(target, language, helpers, '//');
      return invoke(
        fn,
        args,
        target === 'random-below' ? new Set(['Random']) : undefined
      );
    }
    if (!effects.has(target)) {
      throw new Error(`Unsupported ${language} callee ${target}`);
    }
    return invoke(id(a.callee), args, effects.get(target));
  }
  function fragment(term) {
    const [key, a] = term;
    if (key === 'text') {
      return escape(a);
    }
    if (key === 'join' || (key === 'add' && type(term) === 'String')) {
      return fragment(a.left) + fragment(a.right);
    }
    const item = key === 'format-text' ? a.value : term;
    const field = value(item);
    if (item[0] === 'number') {
      const t = spelling(type(item));
      return blood ? `\${${field}${t}}` : `\${${t}(${field})}`;
    }
    return `\${${field}}`;
  }
  function index(array, offset) {
    const i = value(offset);
    if (blood && /^\d+$/u.test(i)) {
      return `${value(array)}[${i}]`;
    }
    return `${value(array)}[${blood ? `(${i}).to_u64()` : `usize(${i})`}]`;
  }
  function binary(key, a) {
    const types = [type(a.left), type(a.right)];
    // Keep Unicode comparison explicit even when a scalar comes from an
    // array or function result whose surface type is ambiguous on readback.
    if (types.every((t) => t === 'String')) {
      const compare = operation('scalar-compare', language, helpers, '//');
      return `(${compare}(${value(a.left)}, ${value(a.right)}) ${operators[key]} 0)`;
    }
    const real = key === 'divide' || types.includes('double');
    const operand = (term, t) => {
      const v = value(term);
      // A literal-only subexpression in an interpolation lacks a type
      // from its destination. Give the arithmetic a concrete operand.
      if (
        !real &&
        t === 'int' &&
        term[0] === 'number' &&
        term === a.left &&
        a.right[0] === 'number'
      ) {
        return blood ? `${v}i64` : `i64(${v})`;
      }
      if (!real || t !== 'int') {
        return v;
      }
      return blood ? `(${v}).to_f64()` : `f64(${v})`;
    };
    return `(${operand(a.left, types[0])} ${operators[key]} ${operand(a.right, types[1])})`;
  }
  function value(term) {
    const [key, a] = term;
    if (
      key === 'join' ||
      key === 'format-text' ||
      (key === 'add' && type(term) === 'String')
    ) {
      return `"${fragment(term)}"`;
    }
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (files.has(key) || key === 'process-arguments') {
      return system(key, a);
    }
    return atom(term);
  }
  function arrayLiteral(term) {
    const literal = `[${term[1].elements[1].map(value).join(', ')}]`;
    return blood ? literal : `${spelling(type(term))}.from(${literal})`;
  }
  function atom(term) {
    const [key, a] = term;
    switch (key) {
      case 'name':
        return name(term);
      case 'number':
        // Validate the signed 64-bit range without converting digits to a double.
        type(term);
        return a;
      case 'bool':
        return JSON.stringify(a);
      case 'text':
        return `"${escape(a)}"`;
      case 'call':
      case 'call-without-arguments':
        return call(a);
      case 'not':
        return `(!(${value(a.operand)}))`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'element':
        return index(a.array, a.index);
      case 'length':
        return blood
          ? `${value(a.array)}.len().to_i64()`
          : `i64(${value(a.array)}.len())`;
      case 'array':
        return arrayLiteral(term);
      case 'new-array':
        return filledArray(term, blood, value, spelling, type);
      default:
        throw new Error(`Unsupported ${language} expression ${key}`);
    }
  }

  return { spelling, value, index, fragment };
}

function copiedStringBindings(rows, type) {
  const copiedStrings = new Set();
  for (const [, kind, a] of rows) {
    if (
      ['declare', 'assign', 'set-element'].includes(kind) &&
      a.value?.[0] === 'name' &&
      type(a.value) === 'String'
    ) {
      copiedStrings.add(id(a.value));
    }
  }
  return copiedStrings;
}

function references(term, names = new Set()) {
  if (term && typeof term === 'object') {
    if (term[0] === 'name') {
      names.add(term[1]);
    } else {
      Object.values(term).forEach((child) => references(child, names));
    }
  }
  return names;
}

// Range expansion binds a private counter to a loop variable even when
// the body ignores it. Only discard unused, side-effect-free integer copies.
function omitUnusedCopies(rows, type) {
  const used = new Set();
  for (const [, kind, a] of rows) {
    references(kind === 'declare' ? a.value : a, used);
  }
  return rows.filter(
    ([, kind, a]) =>
      kind !== 'declare' ||
      a.value[0] !== 'name' ||
      used.has(id(a.name)) ||
      type(a.value) !== 'int'
  );
}

function appendSuffix({ name: target, value: [key, a] }, type, fragment, name) {
  if (
    (key === 'join' || key === 'add') &&
    a.left[0] === 'name' &&
    id(a.left) === id(target) &&
    type(a.left) === 'String' &&
    !references(a.right).has(id(target))
  ) {
    return a.right[0] === 'name' && type(a.right) === 'String'
      ? name(a.right)
      : `"${fragment(a.right)}"`;
  }
  return null;
}

// Kova also enforces lowercase snake_case on locals.
function literalName(literal, blood) {
  const letters = blood ? /^[A-Za-z]+$/u : /^[a-z]+$/u;
  return letters.test(literal) ? literal : encodeLiteral(literal);
}

function controlHead(a, blood, value) {
  const keyword =
    a.kind === 'else'
      ? '} else'
      : a.kind === 'while' && !blood
        ? 'for'
        : a.kind;
  const test = a.condition && value(a.condition);
  const condition =
    test && !(keyword === 'for' && test === 'true') ? ` ${test}` : '';
  return keyword + condition;
}

function source(input, language) {
  const blood = language === 'blood';
  const literals = new Map();
  // Private counters retain the single evaluation of range arguments and
  // keep a loop's induction variable local to its body.
  let rows = scopedRows(expandSteps(input, 'machine'), (name, literal) =>
    literals.set(name, literalName(literal, blood))
  );
  const name = (term) => literals.get(id(term)) ?? id(term);
  specializeEmptyArrays(rows);
  let inferred = callbackTypes(rows);
  if (inferred.inputs.size) {
    rows = lowerCallbacks(rows, inferred);
    inferred = callbackTypes(rows);
  }
  const { type } = inferred;
  if (!blood) {
    rows = omitUnusedCopies(rows, type);
  }
  const { mutable, effects } = analyze(rows);
  const helpers = new Map();
  const { spelling, value, index, fragment } = expressions(
    language,
    name,
    type,
    effects,
    helpers
  );
  const binding = (n) => (!blood && mutable.has(id(n)) ? 'var' : 'let');
  const copiedStrings = copiedStringBindings(rows, type);
  function annotation(item, target) {
    const typed =
      copiedStrings.has(id(target)) ||
      item[0] === 'number' ||
      (blood && ['array', 'new-array'].includes(item[0]));
    return typed ? `: ${spelling(type(item))}` : '';
  }
  const borrowed = new Set();
  function owned(item, bindingValue = true) {
    if (item[0] === 'element' && type(item) === 'String') {
      return `${value(item)}.clone()`;
    }
    return item[0] === 'name' &&
      (borrowed.has(id(item)) || (bindingValue && type(item) === 'String'))
      ? `${value(item)}.clone()`
      : value(item);
  }
  function statement(a) {
    switch (a.kind) {
      case 'declare':
        return `${binding(a.name)} ${name(a.name)}${annotation(a.value, a.name)} = ${owned(a.value)}`;
      case 'assign': {
        const suffix = blood ? null : appendSuffix(a, type, fragment, name);
        return suffix === null
          ? `${name(a.name)} = ${owned(a.value)}`
          : `${name(a.name)}->append(${suffix})`;
      }
      // The list owns each element. The next iteration can reuse its source.
      case 'array-append':
        return `${value(a.array)}${blood ? '.' : '->'}push(${owned(a.value)})`;
      case 'set-element':
        return `${index(a.name, a.index)} = ${owned(a.value)}`;
      case 'return-value':
        return `return ${owned(a.value, false)}`;
      case 'break-loop':
        return 'break';
      case 'evaluate':
        return value(a.expression);
      case 'print':
      case 'print-line': {
        const text = `"${fragment(a.value)}${a.kind === 'print-line' ? '\\n' : ''}"`;
        return blood
          ? `std.sys.Stdio.write_out(${text})?`
          : `try stdout::print(${text}, io)`;
      }
      default:
        throw new Error(`Unsupported ${language} statement ${a.kind}`);
    }
  }
  function block(items, depth) {
    const indent = '    '.repeat(depth);
    return items.flatMap((a, i) => {
      if (!['if', 'while', 'else'].includes(a.kind)) {
        return [indent + statement(a)];
      }
      return [
        `${indent + controlHead(a, blood, value)} {`,
        ...block(a.body, depth + 1),
        ...(items[i + 1]?.kind === 'else' ? [] : [`${indent}}`]),
      ];
    });
  }
  function procedure(a) {
    const fn = id(a.name);
    const needs = effects.get(fn);
    const host = requiresIo(needs);
    const locals = [];
    const args = a.parameters[1].map((p) => {
      const t = type(p);
      let n = name(p);
      if (mutable.has(id(p))) {
        // Array arguments may be temporaries. Copy the read borrow into
        // owned storage before mutation.
        const copy = t?.endsWith('[]') ? '.clone()' : '';
        locals.push(`    ${binding(p)} ${n} = input_${n}${copy}`);
        n = `input_${n}`;
      } else if (t?.endsWith('[]')) {
        borrowed.add(id(p));
      }
      return `${n}: ${spelling(t)}`;
    });
    const t = type(a.name);
    let result = t ? (blood ? ' -> ' : ' ') + spelling(t) : '';
    if (blood && needs.size) {
      const capabilities = [...needs]
        .filter((e) => e !== 'decode')
        .map((e) => `std.sys.${e}`);
      const errors = [
        host && 'std.sys.IoError',
        needs.has('decode') && 'std.Malformed',
      ].filter(Boolean);
      result += ` needs { ${capabilities.join(', ')} } fails { ${errors.join(', ')} }`;
    } else if (!blood) {
      if (needs.has('Env')) {
        args.unshift('ut_args: []String');
      }
      if (host) {
        args.push('io: std::Io');
        result += ' !std::IoError';
      }
    }
    return [
      `fn ${fn}(${args.join(', ')})${result} {`,
      ...locals,
      ...block(a.body, 1),
      '}',
      '',
    ];
  }
  return program(
    recipeTree(rows),
    blood,
    effects.get('main'),
    helpers,
    procedure,
    block
  );
}

function programHeader(blood, needs, helpers) {
  const header = blood
    ? ['namespace recipe']
    : ['import std', 'import std::stdout'];
  if (!blood && [...helpers.values()].some((line) => line.includes('utf8::'))) {
    header.push('import std::utf8');
  }
  if (!blood && needs.has('Random')) {
    header.push('import std::random');
  }
  if (
    !blood &&
    (needs.has('Fs') ||
      helpers.has('ut_read_line') ||
      helpers.has('ut_read_character'))
  ) {
    header.push('import std::fs');
  }
  if (!blood && helpers.has('ut_make_directory')) {
    header.push('import std::path');
  }
  return header;
}

function program(tree, blood, needs, helpers, procedure, block) {
  const functions = tree.filter((a) => isFunction(a.kind)).flatMap(procedure);
  const body = block(
    tree.filter((a) => !isFunction(a.kind)),
    blood ? 2 : 1
  );

  const header = programHeader(blood, needs, helpers);
  const main = blood
    ? [
        `pub fn main() fails { std.sys.IoError${needs.has('decode') ? ', std.Malformed' : ''} } {`,
        '    provide { std.sys.Host } {',
        ...body,
        '    }',
        '}',
      ]
    : [
        `fn main(${needs.has('Env') ? 'args: []String, ' : ''}io: std::Io) !std::IoError {`,
        ...(needs.has('Env') ? ['    let ut_args = args'] : []),
        ...body,
        '}',
      ];
  return [...header, '', ...helpers.values(), ...functions, ...main, ''].join(
    '\n'
  );
}
export const bloodSource = (rows) => source(rows, 'blood');
export const kovaSource = (rows) => source(rows, 'kova');
