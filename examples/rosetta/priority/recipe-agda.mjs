// Render the controlled Python statements directly as Agda IO equations.
// The only shared Agda code is the public runtime library.
import { agdaLibrary } from './agda-integers.mjs';
import { proofRadix } from './recipe-proof-radix.mjs';
import runtime from '../../../data/runtime/agda-equations.json' with { type: 'json' };
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { lowerCallbacks } from './recipe-callbacks.mjs';
import { expandSteps } from './typed-braces.mjs';

const names = {
  int: 'Int',
  boolean: 'Bool',
  double: 'Float',
  String: 'String',
  'String[]': 'Texts',
  'int[]': 'Ints',
  'double[]': 'Reals',
};
const display = {
  int: 'asInt',
  double: 'asDecimal',
  boolean: 'asBool',
  String: 'asText',
};
const builtins = {
  'scalar-length': 'scalarCount',
  'scalar-at': 'scalar',
  'scalar-slice': 'slice',
  'scalar-compare': 'compareText',
  'scalar-characters': 'characters',
  'random-below': 'randomBelow',
};
const filesystem = Object.fromEntries(
  Object.values(runtime.calls)
    .filter(([, , feature]) => feature === 'filesystem')
    .map(([name]) => [
      name.replace(/[A-Z]/gu, (c) => `-${c.toLowerCase()}`),
      name,
    ])
);
const io = {
  ...filesystem,
  'read-character': 'readCharacter',
  'read-line': 'readLine',
  'read-file': 'readFile',
  'read-file-lines': 'readLines',
  'read-file-bytes': 'readBytes',
  'write-file': 'writeFile',
  'write-file-bytes': 'writeBytes',
};
const numeric = new Set(
  runtime.numeric
    .filter((line) => line.includes(' : IO '))
    .map((line) => line.split(' ')[0])
);
const variable = (term) => `v-${id(term)}`;
const procedure = (term) => `f-${id(term)}`;
const isFunction = (a) =>
  ['function', 'function-without-parameters'].includes(a.kind);
function unsupported(key) {
  throw new Error(`Unsupported Agda ${key}`);
}

function literal(text, real) {
  const n = Number(text);
  if (Math.abs(n) > Number.MAX_SAFE_INTEGER || Object.is(n, -0)) {
    unsupported('number');
  }
  if (!real) {
    return n < 0 ? `(integer (negsuc ${-1 - n}))` : `(integer (pos ${n}))`;
  }
  let digits = Number.isInteger(n)
    ? Math.abs(n).toFixed(1)
    : String(Math.abs(n));
  if (digits.includes('e-')) {
    const [mantissa, scale] = digits.split('e-');
    digits = `0.${'0'.repeat(Number(scale) - 1)}${mantissa.replace('.', '')}`;
  }
  return n < 0
    ? `(decimal (primFloatNegate ${digits}))`
    : `(decimal ${digits})`;
}

// Keep each cons chain below the action reader's nesting bound.
// Large literal tables are populated in order from bounded chunks.
function table(items, { type, helpers, value, list }) {
  if (items.length <= 85) {
    return list(items.map(value));
  }
  if (!items.every((item) => ['text', 'number'].includes(item[0]))) {
    unsupported('large dynamic table');
  }
  const name = `f-table${helpers.length}`;
  const element = names[type(items[0])];
  const array = names[`${type(items[0])}[]`];
  const body = ['(next (yield (fetch v-table)) done)'];
  for (let end = items.length; end > 0; end -= 64) {
    const chunk = items.slice(Math.max(0, end - 64), end);
    const start = Number(chunk[0][1]);
    const range =
      element === 'Int' &&
      chunk.every((item, i) => Number(item[1]) === start + i);
    const loop = range
      ? `counting ${value(chunk[0])} ${literal(String(start + chunk.length), false)}`
      : `each ${element} ${list(chunk.map(value))}`;
    const copy =
      '(next (replace v-table (fetch v-offset) (fetch v-item)) (next (assign v-offset (addI (fetch v-offset) (integer (pos 1)))) done))';
    body.unshift(`(next (${loop} (λ v-item → ${copy})) `);
  }
  const sequence = body.join('') + ')'.repeat(body.length - 1);
  const initial = `(fill (integer (pos ${items.length})) ${value(items[0])})`;
  helpers.push(
    `  ${name} : IO ${array}`,
    `  ${name} = (valueOf (local ${array} ${initial} (λ v-table → (local Int (integer (pos 0)) (λ v-offset → ${sequence})))))`
  );
  return `(${name})`;
}

function ioName(key, features) {
  if (key === 'read-line') {
    features.add('lineInput');
  }
  if (key === 'read-character') {
    features.add('characterInput');
  }
  if (Object.hasOwn(filesystem, key)) {
    features.add('filesystem');
  }
  return io[key];
}

function applyWith(features) {
  return (head, ...args) => {
    if (numeric.has(head)) {
      features.add('numeric');
    }
    if (head === 'asDecimal') {
      features.add('decimal');
    }
    return `(${[head, ...args].join(' ')})`;
  };
}

function expressions(type, features, helpers) {
  const apply = applyWith(features);
  const list = (items) =>
    items.reduceRight((tail, item) => apply('cons', item, tail), 'empty');
  function shown(term) {
    const head = display[type(term)] ?? unsupported('printed value');
    return apply(head, value(term));
  }
  function parts(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && type(term) === 'String')) {
      return [...parts(a.left), ...parts(a.right)];
    }
    if (key === 'format-text') {
      return parts(a.value);
    }
    return [shown(term)];
  }
  function binary(op, { left, right }) {
    const t = type(left);
    if (t === 'String') {
      return apply(
        runtime.ops[op],
        apply('compareText', value(left), value(right)),
        literal('0', false)
      );
    }
    if (t === 'boolean' && ['equal', 'notEqual'].includes(op)) {
      if (op === 'notEqual') {
        features.add('booleanComparison');
      }
      return apply(`${op}B`, value(left), value(right));
    }
    const real =
      op === 'realDivide' || t === 'double' || type(right) === 'double';
    const head =
      real && op !== 'realDivide' ? runtime.ops[`${op}-real`] : runtime.ops[op];
    if (!head) {
      unsupported(op);
    }
    const operand = (x) =>
      real && type(x) === 'int' ? apply('toFloat', value(x)) : value(x);
    return apply(head, operand(left), operand(right));
  }
  function call(a) {
    const key = a.callee[1];
    if (key === 'scalar-at' || key === 'random-below') {
      features.add(key === 'scalar-at' ? 'scalarItem' : 'random');
    }
    if (key.endsWith('-radix')) {
      unsupported(key);
    }
    const head = builtins[key] ?? procedure(a.callee);
    return apply(head, ...(a.arguments?.[1] ?? []).map(value));
  }
  function value(term) {
    const [key, a] = term;
    if (
      key === 'join' ||
      key === 'format-text' ||
      (key === 'add' && type(term) === 'String')
    ) {
      return apply('interpolate', list(parts(term)));
    }
    const op =
      key === 'integer-divide'
        ? 'divide'
        : key === 'divide'
          ? 'realDivide'
          : key.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
    if (Object.hasOwn(runtime.ops, op)) {
      return binary(op, a);
    }
    if (Object.hasOwn(io, key)) {
      return apply(ioName(key, features), ...Object.values(a).map(value));
    }
    return atom(term);
  }
  function atom(term) {
    const [key, a] = term;
    switch (key) {
      case 'process-arguments':
        if (a.includeProgram?.[1]) {
          unsupported('program name');
        }
        return apply('arguments');
      case 'name':
        return apply('fetch', variable(term));
      case 'number':
        return literal(a, type(term) === 'double');
      case 'text':
        return apply('string', JSON.stringify(a));
      case 'bool':
        return apply('boolean', JSON.stringify(a));
      case 'array':
        return table(a.elements[1], { type, helpers, value, list });
      case 'new-array':
        return apply('fill', value(a.length), value(a.fill));
      case 'length':
        return apply('lengthOf', value(a.array));
      case 'element':
        return apply('indexOf', value(a.array), value(a.index));
      default:
        return operation(term);
    }
  }
  function operation(term) {
    const [key, a] = term;
    switch (key) {
      case 'not':
      case 'negate':
        features.add('predicates');
        return apply(
          key === 'not'
            ? 'notB'
            : type(term) === 'double'
              ? 'negateF'
              : 'negateI',
          value(a.operand)
        );
      case 'call':
      case 'call-without-arguments':
        return call(a);
      case 'function-reference':
        return apply('callback', procedure(a.name));
      case 'invoke':
        if (a.arguments[1].length !== 1) {
          unsupported('callback');
        }
        return apply('invoke', value(a.target), value(a.arguments[1][0]));
      case 'lambda':
        if (a.parameters[1].length !== 1) {
          unsupported('lambda');
        }
        return apply(
          'closure',
          apply('λ', variable(a.parameters[1][0]), '→', value(a.body))
        );
      default:
        return unsupported(key);
    }
  }
  return { value, shown };
}

function signatures(rows) {
  for (const [, kind, a] of rows) {
    if (
      kind === 'for' &&
      !a.end &&
      (a.last[0] !== 'subtract' ||
        a.last[1].right[0] !== 'number' ||
        a.last[1].right[1] !== '1')
    ) {
      unsupported('inclusive range');
    }
  }
  let program = scopedRows(expandSteps(proofRadix(rows), 'machine'));
  specializeEmptyArrays(program);
  let inferred = callbackTypes(program);
  // The native Unary type only accepts a single integer and returns one.
  const unary = (fn) =>
    fn.parameters[1].length === 1 &&
    inferred.type(fn.parameters[1][0]) === 'int' &&
    inferred.type(fn.name) === 'int';
  if (
    !inferred.lifted &&
    [...inferred.inputs.values()].some((fns) => ![...fns].every(unary))
  ) {
    program = lowerCallbacks(program, inferred);
    inferred = callbackTypes(program);
  }
  const { type, inputs, handles } = inferred;
  function spelling(term) {
    if (handles.has(id(term)) || inputs.has(id(term))) {
      for (const fn of inputs.get(id(term)) ?? []) {
        const args = fn.parameters[1];
        if (
          args.length !== 1 ||
          type(args[0]) !== 'int' ||
          type(fn.name) !== 'int'
        ) {
          unsupported('callback signature');
        }
      }
      return 'Unary';
    }
    return names[type(term)] ?? unsupported('type');
  }
  return { program, type, spelling, handles };
}

export function agdaSource(rows) {
  const { program, type, spelling, handles } = signatures(rows);
  const helpers = [];
  const features = new Set();
  const { value, shown } = expressions(type, features, helpers);
  // The library supplies appendInt only. For text, allocate one extra
  // slot initialized to the new value and copy the old prefix.
  function appendText(a) {
    if (!features.has('appendText')) {
      features.add('appendText');
      const length = '(lengthOf (fetch v-prefix))';
      const initial = `(fill (addI ${length} (integer (pos 1))) (fetch v-extra))`;
      const copy =
        '(replace v-copy (fetch v-i) (indexOf (fetch v-prefix) (fetch v-i)))';
      const loop = `(counting (integer (pos 0)) ${length} (λ v-i → (next ${copy} done)))`;
      const body = `(next ${loop} (next (yield (fetch v-copy)) done))`;
      helpers.push(
        '  f-appendText : IO Texts → IO String → IO Texts',
        `  f-appendText a-prefix a-extra = (valueOf (local Texts a-prefix (λ v-prefix → (local String a-extra (λ v-extra → (local Texts ${initial} (λ v-copy → ${body})))))))`
      );
    }
    return `(assign ${variable(a.array)} (f-appendText ${value(a.array)} ${value(a.value)}))`;
  }
  function action(a, otherwise) {
    switch (a.kind) {
      case 'assign':
        return `(assign ${variable(a.name)} ${value(a.value)})`;
      case 'set-element':
        return `(replace ${variable(a.name)} ${value(a.index)} ${value(a.value)})`;
      case 'array-append':
        if (type(a.array) === 'String[]') {
          return appendText(a);
        }
        if (type(a.array) !== 'int[]') {
          unsupported('array growth');
        }
        features.add('growth');
        return `(appendInt ${variable(a.array)} ${value(a.value)})`;
      case 'if':
        return otherwise
          ? `(branch ${value(a.condition)} ${block(a.body)} ${block(otherwise.body)})`
          : `(whenTrue ${value(a.condition)} ${block(a.body)})`;
      case 'while':
        return `(while ${value(a.condition)} ${block(a.body)})`;
      case 'return-value':
        return `(yield ${value(a.value)})`;
      case 'break-loop':
        return '(stopLoop unit)';
      case 'evaluate':
        return `(effect ${value(a.expression)})`;
      case 'print':
      case 'print-line':
        return `(${a.kind === 'print' ? 'write' : 'line'} ${shown(a.value)})`;
      default:
        return unsupported(a.kind);
    }
  }
  function local(name, initial, tail) {
    return `(local ${spelling(name)} ${initial} (λ ${variable(name)} → ${tail}))`;
  }
  function block(body) {
    let tail = 'done';
    for (let i = body.length - 1; i >= 0; i--) {
      const a = body[i];
      if (a.kind === 'declare') {
        tail = local(a.name, value(a.value), tail);
      } else if (a.kind === 'else') {
        if (body[--i]?.kind !== 'if') {
          unsupported('else');
        }
        tail = `(next ${action(body[i], a)} ${tail})`;
      } else {
        tail = `(next ${action(a)} ${tail})`;
      }
    }
    return tail;
  }
  function equation(fn) {
    const params = fn.parameters[1];
    const result =
      handles.has(id(fn.name)) || type(fn.name) ? spelling(fn.name) : '⊤';
    const signature = [...params.map(spelling), result]
      .map((t) => `IO ${t}`)
      .join(' → ');
    const args = params.map((p) => `a-${id(p)}`);
    const body = params.reduceRight(
      (tail, p, i) => local(p, args[i], tail),
      block(fn.body)
    );
    const name = procedure(fn.name);
    return [
      `  ${name} : ${signature}`,
      `  ${[name, ...args].join(' ')} = (${result === '⊤' ? 'execute' : 'valueOf'} ${body})`,
    ];
  }
  const tree = recipeTree(program);
  const functions = tree.filter(isFunction);
  const equations = functions.flatMap(equation);
  const statements = tree.filter((a) => !isFunction(a));
  let main;
  if (
    statements.length > 120 &&
    statements.every((a) => a.kind === 'print-line')
  ) {
    // The top-level print calls share no local bindings.
    main = 'done';
    for (let end = statements.length; end > 0; end -= 80) {
      const name = `f-print${end}`;
      const group = block(statements.slice(Math.max(0, end - 80), end));
      helpers.push(`  ${name} : IO ⊤`, `  ${name} = (execute ${group})`);
      main = `(next (effect (${name})) ${main})`;
    }
  } else {
    main = block(statements);
  }
  const definitions =
    equations.length || helpers.length
      ? ['{-# NON_TERMINATING #-}', 'mutual', ...helpers, ...equations, '']
      : [];
  const modules = [
    'growth',
    'predicates',
    'booleanComparison',
    'characterInput',
    'filesystem',
    'random',
    'numeric',
  ].filter((key) => features.has(key));
  return [
    agdaLibrary(
      features.has('lineInput'),
      features.has('scalarItem'),
      features.has('decimal')
    ),
    ...modules.flatMap((key) => runtime[key]),
    '',
    ...definitions,
    'main : IO ⊤',
    `main = (execute ${main})`,
    '',
  ].join('\n');
}
