// Agda evaluates expressions in IO, in source order. A block returns
// an Outcome so loops can distinguish break, continue and a function result.
import data from '../../../data/runtime/agda-equations.json' with { type: 'json' };
import { selectionPlan } from './agda-selection.js';
import { withOrigin } from '../translation/source-origins.js';
import { rewrite, walk } from './tree.js';
import { collectionOperations } from './collections.js';
const { types, ops, calls } = data;
export const legacyPrefix = `${data.library.join('\n')}\n`;
const previousPrefix = legacyPrefix.replace(
  data.legacyLineInput.join('\n'),
  () => data.lineInput.join('\n')
);
// Keep exact earlier preludes readable, including the pinned Rosetta sources.
const collectionPrefix = Object.entries(data.collectionUpdates).reduce(
  (library, [before, after]) => library.replaceAll(before, () => after),
  previousPrefix
);
const scalarPrefix = collectionPrefix.replace(
  data.legacyScalarItem,
  data.scalarItem
);
const prefix = scalarPrefix.replace(data.legacyDecimal, () =>
  data.decimal.join('\n')
);
export const libraryPrefixes = [
  prefix,
  scalarPrefix,
  collectionPrefix,
  previousPrefix,
  legacyPrefix,
];
const random = `${data.random.join('\n')}\n`;
export const booleanComparison = `${data.booleanComparison.join('\n')}\n`;
export const byteStream = `${data.byteStream.join('\n')}\n`;
export const filesystem = `${data.filesystem.join('\n')}\n`;
export const characterInput = `${data.characterInput.join('\n')}\n`;
export const floorDivision = `${data.floorDivision.join('\n')}\n`;
export const predicates = `${data.predicates.join('\n')}\n`;
export const chunks = `${data.chunks.join('\n')}\n`;
export const growth = `${data.growth.join('\n')}\n`;
export const itemGrowth = `${data.itemGrowth.join('\n')}\n`;
export const commandLine = `${data.commandLine.join('\n')}\n`;
const network = `${data.network.join('\n')}\n`;
const app = (...args) => `(${args.join(' ')})`;
const bound = (name, body) => app('λ', id('v', name), '→', body);
function requireValue(value) {
  if (!value) {
    throw new RangeError('Outside Agda IO expressions');
  }
  return value;
}
function id(prefixName, name) {
  name = name.replaceAll('_', '-');
  requireValue(
    typeof name === 'string' &&
      /^[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$/u.test(name)
  );
  return `${prefixName}-${name}`;
}
const variable = (name) => id('v', name);
const type = (t) => requireValue(Object.hasOwn(types, t) && types[t]);
const list = (values, emit) =>
  values.reduceRight((tail, v) => app('cons', emit(v), tail), 'empty');
// Keep the list spine short without increasing the application depth budget.
function arrayLiteral(values) {
  if (values.length <= 256) {
    return list(values, expr);
  }
  const mid = Math.floor(values.length / 2);
  return app(
    'joinChunks',
    arrayLiteral(values.slice(0, mid)),
    arrayLiteral(values.slice(mid))
  );
}
function number(x) {
  const n = x.value;
  requireValue(
    Number.isFinite(n) &&
      Math.abs(n) <= Number.MAX_SAFE_INTEGER &&
      !Object.is(n, -0)
  );
  if (x.type === 'real') {
    let s = Number.isInteger(n) ? Math.abs(n).toFixed(1) : String(Math.abs(n));
    // The magnitude bound above leaves only negative exponents. Preserve
    // every significant digit in the decimal syntax accepted by the reader.
    if (s.includes('e-')) {
      const [digits, places] = s.split('e-');
      s = `0.${'0'.repeat(Number(places) - 1)}${digits.replace('.', '')}`;
    }
    return app('decimal', n < 0 ? app('primFloatNegate', s) : s);
  }
  requireValue(Number.isInteger(n));
  return app('integer', n < 0 ? app('negsuc', -n - 1) : app('pos', n));
}
function builtin(x) {
  const key = x.kind === 'CollectionCall' ? x.operation : x.kind;
  const spec = requireValue(Object.hasOwn(calls, key) && calls[key]);
  const args = x.arguments ?? [];
  requireValue(!x.includeProgram && args.length === spec[1]);
  return app(spec[0], ...args.map(expr));
}
function show(x) {
  const fn = {
    integer: 'asInt',
    real: 'asDecimal',
    boolean: 'asBool',
    text: 'asText',
  }[x.kind === 'Text' ? 'text' : x.type];
  return app(requireValue(fn), expr(x));
}
function booleanInequality(x) {
  return (
    x.kind === 'Binary' &&
    x.operator === 'notEqual' &&
    x.left.type === 'boolean' &&
    x.right.type === 'boolean'
  );
}
export const numeric = `${data.numeric.join('\n')}\n`;
const numericHelpers = new Set(
  data.numeric
    .filter((line) => line.includes(' : IO '))
    .map((line) => line.split(' ')[0])
);
export function expressionHelpers(body) {
  let numbers = false;
  let joined = false;
  let integers = false;
  let items = false;
  for (const { token } of applicationTokens(body)) {
    numbers ||= numericHelpers.has(token);
    joined ||= token === 'joinChunks';
    integers ||= token === 'appendInt';
    items ||= token === 'appendItem';
  }
  return {
    append: (integers ? growth : '') + (items ? itemGrowth : ''),
    expressions: (numbers ? numeric : '') + (joined ? chunks : ''),
  };
}
function operand(v, expected) {
  if (expected === 'real' && v.type === 'integer') {
    return v.kind === 'Number'
      ? number({ ...v, type: 'real' })
      : app('toFloat', expr(v));
  }
  requireValue(v.type === expected);
  return expr(v);
}
function binary(x) {
  if (
    ['equal', 'notEqual'].includes(x.operator) &&
    x.left.type === 'boolean' &&
    x.right.type === 'boolean'
  ) {
    return app(`${x.operator}B`, expr(x.left), expr(x.right));
  }
  const real = [x, x.left, x.right].some((v) => v.type === 'real');
  const key =
    real && x.operator !== 'realDivide' ? `${x.operator}-real` : x.operator;
  const op = requireValue(Object.hasOwn(ops, key) && ops[key]);
  const expected = real
    ? 'real'
    : ['and', 'or'].includes(key)
      ? 'boolean'
      : 'integer';
  return app(op, operand(x.left, expected), operand(x.right, expected));
}
function unary(x) {
  if (x.operator === 'negate') {
    requireValue(['integer', 'real'].includes(x.operand.type));
    return app(
      x.operand.type === 'real' ? 'negateF' : 'negateI',
      expr(x.operand)
    );
  }
  requireValue(x.operator === 'not' && x.operand.type === 'boolean');
  return app('notB', expr(x.operand));
}
function expr(x) {
  switch (x.kind) {
    case 'ProcessArguments':
      return x.includeProgram ? app('programArguments') : builtin(x);
    case 'Number':
      return number(x);
    case 'Text':
      requireValue(!/(?![\n\r\t])[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(x.value));
      return app('string', JSON.stringify(x.value));
    case 'Boolean':
      return app('boolean', String(x.value));
    case 'Name':
      return app('fetch', variable(x.name));
    case 'Unary':
      return unary(x);
    case 'Binary':
      return binary(x);
    case 'ArrayLiteral':
      return arrayLiteral(x.elements);
    case 'Length':
      return app('lengthOf', expr(x.array));
    case 'Index':
      return app('indexOf', expr(x.array), expr(x.index));
    case 'NewArray':
      return app('fill', expr(x.length), expr(x.fill));
    case 'Interpolation':
      return app('interpolate', list(x.parts, show));
    default:
      return invocation(x);
  }
}
function invocation(x) {
  switch (x.kind) {
    case 'ObjectConstruction':
      return app(id('c', x.className), ...x.arguments.map(expr));
    case 'ObjectFieldRead':
      requireValue(x.object.kind === 'ObjectSelf');
      return app('getField', 'self', memberName(x.property));
    case 'MethodCall':
      return app(
        x.type === 'nothing' ? 'runMethod' : 'readMethod',
        expr(x.object),
        memberName(x.property),
        list(x.arguments, expr)
      );
    case 'Call':
      return app(id('f', x.callee), ...x.arguments.map(expr));
    case 'FunctionReference':
      return app(
        x.type === 'function<;integer>' ? 'worker' : 'callback',
        id('f', x.name)
      );
    case 'Invoke':
      requireValue(x.arguments.length === 1);
      return app('invoke', expr(x.target), expr(x.arguments[0]));
    case 'Lambda':
      requireValue(
        x.parameters.length === 1 && x.type === 'function<integer;integer>'
      );
      return app('closure', bound(x.parameters[0], expr(x.body)));
    default:
      return builtin(x);
  }
}
function printAction(s) {
  const error = s.kind === 'PrintError';
  const head = error
    ? s.newline
      ? 'errorLine'
      : 'errorWrite'
    : s.newline
      ? 'line'
      : 'write';
  return app(head, show(s.value));
}
function mutation(s) {
  switch (s.kind) {
    case 'Assignment':
      requireValue(s.operator === '=');
      return app('assign', variable(s.name), expr(s.value));
    case 'ArrayAppend':
      requireValue(s.array.kind === 'Name');
      if (s.array.type === 'array' && s.value.type === 'integer') {
        return app('appendInt', variable(s.array.name), expr(s.value));
      }
      requireValue(
        (s.array.type === 'array<text>' && s.value.type === 'text') ||
          (s.array.type === 'array<real>' && s.value.type === 'real')
      );
      return app('appendItem', variable(s.array.name), expr(s.value));
    case 'IndexAssignment':
      return app('replace', variable(s.name), expr(s.index), expr(s.value));
  }
}
function statement(s) {
  if (['Assignment', 'ArrayAppend', 'IndexAssignment'].includes(s.kind)) {
    return mutation(s);
  }
  if (s.kind === 'LoopControl') {
    return app({ break: 'stopLoop', continue: 'skipRest' }[s.action], 'unit');
  }
  switch (s.kind) {
    case 'ObjectFieldWrite':
      requireValue(s.object.kind === 'ObjectSelf');
      return app('setField', 'self', memberName(s.property), expr(s.value));
    case 'PrintError':
    case 'Print':
      return printAction(s);
    case 'Evaluate':
      return app('effect', expr(s.expression));
    case 'Return':
      return app('yield', s.value ? expr(s.value) : 'unit');
    case 'While':
      return app('while', expr(s.condition), block(s.body));
    case 'If':
      return s.otherwise
        ? app('branch', expr(s.condition), block(s.then), block(s.otherwise))
        : app('whenTrue', expr(s.condition), block(s.then));
    case 'ForEach':
      return app(
        'each',
        type(s.type),
        expr(s.array),
        bound(s.variable, block(s.body))
      );
    case 'CountingLoop':
      requireValue(!s.step);
      return app(
        'counting',
        expr(s.start),
        expr(s.end),
        bound(s.variable, block(s.body))
      );
    default:
      return requireValue(false);
  }
}
function block(b) {
  if (b.kind === 'If') {
    return app('next', statement(b), 'done');
  }
  // Group long output sequences without increasing the parser depth limit.
  const size = 64;
  if (
    b.statements.length > size &&
    b.statements.every((s) => ['Print', 'PrintError'].includes(s.kind))
  ) {
    let tail = 'done';
    for (let end = b.statements.length; end > 0; end -= size) {
      const statements = b.statements.slice(Math.max(0, end - size), end);
      tail = app('next', block({ statements }), tail);
    }
    return tail;
  }
  return b.statements.reduceRight((tail, s) => {
    if (s.kind === 'Comment') {
      // Group the remaining action so a comment also has a home before done.
      const text = commentText(s.text);
      return `(\n    -- ${text}\n    ${tail})`;
    }
    if (s.kind === 'Blank') {
      return tail;
    }
    if (s.kind === 'Declaration') {
      return app('local', type(s.type), expr(s.value), bound(s.name, tail));
    }
    return app('next', statement(s), tail);
  }, 'done');
}
// A continuation stays inside its equation or declaration. Each new
// statement already has its own parentheses, even for adjacent comments.
function commentText(text) {
  return text.replaceAll(/\r(?!\n)|\n/gu, '\n    -- ');
}

function comments(owner, indent) {
  return (owner.comments ?? []).map(
    (text) => `${indent}-- ${commentText(text)}`
  );
}
function equation(f) {
  const name = id('f', f.name);
  const signature = [
    ...f.parameters.map((p) => type(p.type)),
    type(f.returnType),
  ]
    .map((t) => `IO ${t}`)
    .join(' → ');
  const params = f.parameters.map((p) => id('a', p.name));
  const code = f.parameters.reduceRight(
    (tail, p, i) => app('local', type(p.type), params[i], bound(p.name, tail)),
    block(f.body)
  );
  return [
    ...comments(f, '  '),
    `  ${name} : ${signature}`,
    `  ${[name, ...params].join(' ')} = ${app(
      f.returnType === 'nothing' ? 'execute' : 'valueOf',
      code
    )}`,
  ];
}
function usesNetwork(x) {
  return (
    x.kind.startsWith('Tcp') ||
    [x.type, x.returnType].some(
      (type) => type === 'tcp-stream' || type === 'tcp-listener'
    )
  );
}
// The reader supplies a flat list of declarations followed by main's actions.
function returnsStatus(program) {
  const items = Array.isArray(program) ? program : program.main?.statements;
  return items?.some((item) => item.kind === 'Return' && item.value);
}
export function runtimeFeatures(program) {
  const flags = {
    cli: Boolean(returnsStatus(program)),
    byteStream: false,
    characterInput: false,
    filesystem: false,
    booleanComparison: false,
    floorDivision: false,
    predicates: false,
    random: false,
    network: false,
  };
  walk(program, (x) => {
    flags.cli ||= x.kind === 'ProcessArguments' && x.includeProgram === true;
    flags.floorDivision ||= x.operator === 'floorDivide';
    flags.predicates ||= x.kind === 'Unary' || x.operation === 'map-has';
    flags.booleanComparison ||= booleanInequality(x);
    flags.byteStream ||= x.kind === 'ReadByte' || x.kind === 'WriteByte';
    flags.characterInput ||= x.kind === 'ReadCharacter';
    flags.filesystem ||= calls[x.kind]?.[2] === 'filesystem';
    flags.random ||= x.kind === 'RandomBelow';
    flags.network ||= usesNetwork(x);
  });
  return flags;
}
function runtime(flags, append) {
  return (
    prefix +
    (flags.cli ? commandLine : '') +
    append +
    (flags.floorDivision ? floorDivision : '') +
    (flags.predicates ? predicates : '') +
    (flags.booleanComparison ? booleanComparison : '') +
    (flags.byteStream ? byteStream : '') +
    (flags.characterInput ? characterInput : '') +
    (flags.filesystem ? filesystem : '') +
    (flags.random ? random : '')
  );
}
function needsActionBody(x) {
  return (
    (x.kind === 'Evaluate' && x.expression.kind === 'Call') ||
    (x.kind === 'CountingLoop' && x.body.statements.length !== 1) ||
    (x.kind === 'If' && !x.otherwise) ||
    (x.kind === 'Function' &&
      (x.body.statements.length > 1 || x.body.statements[0]?.kind === 'If'))
  );
}
function needsIO(program) {
  let needed = false;
  walk(program, (x) => {
    if (
      Object.hasOwn(calls, x.kind) ||
      [
        'PrintError',
        'While',
        'ForEach',
        'ArrayLiteral',
        'CollectionCall',
        'NewArray',
        'Lambda',
        'Invoke',
        'Interpolation',
        'ArrayAppend',
        'Assignment',
        'IndexAssignment',
      ].includes(x.kind) ||
      (['divide', 'remainder'].includes(x.operator) &&
        x.right.kind !== 'Number') ||
      (x.operator === 'equal' && x.left.type === 'boolean') ||
      (x.kind === 'Number' && x.value < 0) ||
      x.type === 'real' ||
      (x.kind === 'Function' && x.parameters.some((p) => p.type === 'array')) ||
      [
        'not',
        'notEqual',
        'greater',
        'greaterOrEqual',
        'subtract',
        'floorDivide',
        'power',
        'negate',
      ].includes(x.operator) ||
      needsActionBody(x)
    ) {
      needed = true;
    }
  });
  return needed;
}
function definitions(program) {
  const lines = comments(program, '');
  if (lines.length) {
    lines.push('');
  }
  if (program.functions.length || program.definitions?.length) {
    lines.push(
      '{-# NON_TERMINATING #-}',
      'mutual',
      ...(program.definitions ?? []).flatMap(classDefinition),
      ...program.functions.flatMap(equation),
      ''
    );
  }
  return lines;
}

// Consume one token at the cursor. An unfinished string ends the parse.
function* applicationTokens(source) {
  const unquoted = /-- [^\r\n]*(?:\r?\n {4}-- [^\r\n]*)*|\s+|[()]|[^\s()"]+/uy;
  let cursor = 0;
  while (cursor < source.length) {
    if (source[cursor] !== '"') {
      unquoted.lastIndex = cursor;
      const token = requireValue(unquoted.exec(source))[0];
      cursor = unquoted.lastIndex;
      if (!/\s/u.test(token[0])) {
        yield { token, start: unquoted.lastIndex - token.length };
      }
      continue;
    }
    const start = cursor++;
    while (cursor < source.length && source[cursor] !== '"') {
      if (source[cursor++] === '\\') {
        requireValue('"\\nrt'.includes(source[cursor++]));
      }
    }
    requireValue(cursor < source.length);
    yield { token: source.slice(start, ++cursor), start };
  }
}

function isSequenceTail(parts) {
  const [head] = parts;
  return (
    (typeof head === 'string' &&
      head.startsWith('-- ') &&
      parts.length === 1) ||
    ((head === 'next' || head === 'cons') && parts.length === 2) ||
    (head === 'local' && parts.length === 3)
  );
}

export function application(source, locate, offset = 0) {
  // body() and list() consume sequence tails iteratively. Give those
  // tails a separate budget from nested expressions.
  const root = [];
  const stack = [{ parts: root, depth: 0, listTails: 0 }];
  for (const { token, start } of applicationTokens(source)) {
    const { parts, depth, listTails } = stack.at(-1);
    if (token === '(') {
      const childDepth = depth + (isSequenceTail(parts) ? 0 : 1);
      // A long literal can have many more cells than a block has statements.
      const tails =
        listTails + Number(parts[0] === 'cons' && parts.length === 2);
      requireValue(
        childDepth < 100 && stack.length - tails <= 160 && stack.length <= 512
      );
      const child = [];
      parts.push(child);
      stack.push({ parts: child, depth: childDepth, listTails: tails });
    } else if (token === ')') {
      requireValue(stack.length > 1 && typeof parts[0] === 'string');
      stack.pop();
    } else {
      if (
        locate &&
        (token.startsWith('-- ') ||
          (parts.length === 1 && parts[0] === 'fetch'))
      ) {
        withOrigin(
          parts,
          locate(offset + start, offset + start + token.length)
        );
      }
      parts.push(token);
    }
  }
  requireValue(stack.length === 1 && root.length === 1);
  return root[0];
}
function supportsImports(imports, flags) {
  const stdio = flags.cli || flags.byteStream;
  return (
    !imports?.length ||
    imports.every((item) => data.standardImports.includes(item)) ||
    (stdio && imports.length === 1 && imports[0] === '#include <stdio.h>')
  );
}
export function agdaPlan(program, target) {
  if (target !== 'agda' || program.kind !== 'Program') {
    return;
  }
  return selectionPlan(program) ?? actionPlan(program);
}
// In the IO grammar each statement encloses its continuation. Cutting the
// text between two comment markers would leave that application unclosed.
// The containing module supplies the runtime and any free names. As in
// ordinary inference, unknown arithmetic and display operands default to Int.
export function agdaFragment(program) {
  if (program.imports?.length || program.definitions?.length) {
    return undefined;
  }
  let free = false;
  const typed = rewrite(program, (item) => {
    if (
      !item.type &&
      (['Name', 'Call', 'AbsoluteValue'].includes(item.kind) ||
        collectionOperations.get(item.operation)?.result === 'element')
    ) {
      free = true;
      item.type = 'integer';
    }
    return item;
  });
  if (!free && !returnsStatus(typed) && !needsIO(typed)) {
    return undefined;
  }
  try {
    if (typed.functions.length) {
      const lines = definitions(typed);
      validateEquations(lines);
      const text = lines.join('\n');
      requireValue(text.length <= 64000);
      return text;
    }
    return fragmentAction(typed);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return undefined;
  }
}

function fragmentAction(typed) {
  const statements = [
    ...(typed.comments ?? []).map((text) => ({ kind: 'Comment', text })),
    ...typed.main.statements,
  ];
  const value =
    statements.length === 1 && statements[0].kind === 'Evaluate'
      ? expr(statements[0].expression)
      : undefined;
  // A bare "empty" is also a valid identifier in a pure equation.
  const text = value && value !== 'empty' ? value : block({ statements });
  requireValue(text.length <= 64000);
  application(text);
  return `${text}\n`;
}

// Generated equations must fit the same bounds as handwritten input.
function validateEquations(lines) {
  for (const line of lines) {
    const sep = line.indexOf(' = ');
    if (sep >= 0 && !line.trimStart().startsWith('-- ')) {
      application(line.slice(sep + 3));
    }
  }
}
function actionPlan(program) {
  if (
    !program.definitions?.length &&
    !program.imports?.includes('#include <iostream>') &&
    !returnsStatus(program) &&
    !needsIO(program)
  ) {
    return;
  }
  try {
    const flags = runtimeFeatures(program);
    const { cli } = flags;
    requireValue(supportsImports(program.imports, flags));
    const lines = definitions(program);
    lines.push(
      'main : IO ⊤',
      `main = ${app(cli ? 'executeStatus' : 'execute', block(program.main))}`,
      ''
    );
    const body = lines.join('\n');
    requireValue(body.length <= 64000);
    validateEquations(lines);
    const helpers = expressionHelpers(body);
    const prelude =
      runtime(flags, helpers.append) +
      helpers.expressions +
      (flags.network ? network : '');
    return `${prelude}\n${body}`;
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    if (globalThis.process?.env?.UT_TRACE_AGDA === '1') {
      console.warn(error.stack);
    }
  }
}

export { prefix, network, random };
export const agdaCapabilities = data.capabilities;

function memberName(name) {
  return JSON.stringify(id('m', name).slice(2));
}
function members(methods) {
  return methods.reduceRight((tail, m) => {
    const code = m.parameters.reduceRight(
      (rest, p, i) =>
        app('parameter', 'params', app('pos', i), bound(p.name, rest)),
      block(m.body)
    );
    return app(
      'member',
      app('method', memberName(m.name), app('λ', 'self', 'params', '→', code)),
      tail
    );
  }, '[]');
}
function classDefinition(c) {
  requireValue(
    c.kind === 'ClassDefinition' &&
      c.hasConstructor &&
      c.parameters.length === c.fields.length
  );
  const fields = c.fields.reduceRight((tail, f, i) => {
    requireValue(f.parameter === c.parameters[i]);
    return app('initialize', memberName(f.name), id('a', f.parameter), tail);
  }, 'newMap');
  const key = id('c', c.name);
  const lhs = [key, ...c.parameters.map((p) => id('a', p))].join(' ');
  return [
    ...comments(c, '  '),
    `  ${key} : ${'IO Int → '.repeat(c.parameters.length)}IO Object`,
    `  ${lhs} = ${app('build', fields, members(c.methods))}`,
  ];
}
