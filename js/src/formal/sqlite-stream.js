// Read and emit ordered recursive SQLite queries for stdin-driven programs.
import { name, node, number, text } from '../meta/tree.js';
import { liftEach } from '../meta/sqlite-vector.js';
import { flowLimit, readFlowBlock } from '../meta/sqlite-flow.js';
import {
  planStream,
  streamColumns,
  streamDivisions,
  streamOperations,
  streamOperators,
} from '../meta/sqlite-stream.js';
import { SyntaxError } from './lexer.js';

const column = (types, key) => {
  const type = types.get(key);
  return `${type === 'array<text>' ? 'v' : type[0]}_${key}`;
};
const tag = (query) =>
  query.name
    ? `fn_${query.returnType[0]}_${query.name.replaceAll('-', '__')}`
    : 'ut_stream';

function usesChar(value) {
  return value === '\t' || /[\0\r\n]/u.test(value);
}

function renderText(expr) {
  if (usesChar(expr.value)) {
    return `char(${[...expr.value].map((c) => c.codePointAt(0)).join(', ')})`;
  }
  return `'${expr.value.replaceAll("'", "''")}'`;
}

function renderBinary(expr, write) {
  if (streamDivisions.has(expr.operator)) {
    return `${streamDivisions.get(expr.operator)}(${write(expr.left)}, ${write(expr.right)})`;
  }
  return `(${write(expr.left)} ${streamOperators.get(expr.operator)} ${write(expr.right)})`;
}

const streamInputs = new Map([
  ['ReadCharacter', 'ut_read_character()'],
  ['ReadLine', 'ut_read_line()'],
  ['ProcessArguments', "coalesce(:ut_arguments, '[]')"],
]);

function renderArray(length, write) {
  if (length.kind === 'Name') {
    // One zero per byte. An empty blob must produce [] as well.
    return `printf('[%s]', rtrim(replace(hex(zeroblob(${write(length)})), '00', '0,'), ','))`;
  }
  return `json_array(${Array(length.value).fill(0).join(', ')})`;
}

function renderAtom(expr, types) {
  switch (expr.kind) {
    case 'Number':
      return String(expr.value);
    case 'Text':
      return renderText(expr);
    case 'Name':
      return column(types, expr.name);
    case 'RandomBelow':
      return `ut_random_below(${expr.arguments[0].value})`;
    case 'ArrayLiteral':
      return `json(json_array(${expr.elements.map((n) => renderAtom(n, types)).join(', ')}))`;

    default:
      return streamInputs.get(expr.kind);
  }
}

function render(expr, types, helper) {
  const atom = renderAtom(expr, types);
  if (atom !== undefined) {
    return atom;
  }
  const write = (value) => render(value, types, helper);
  switch (expr.kind) {
    case 'NewArray':
      return renderArray(expr.length, write);
    case 'Length':
      return `json_array_length(${write(expr.array)})`;
    case 'Index':
      return `json_extract(${write(expr.array)}, printf('$[%d]', ${write(expr.index)}))`;
    case 'IndexAssignment':
      return `json_set(${column(types, expr.name)}, printf('$[%d]', ${write(expr.index)}), ${write(expr.value)})`;
    case 'Interpolation':
      return `ut_join(${expr.parts.map(write).join(', ')})`;
    case 'Binary':
      return renderBinary(expr, write);
    case 'Unary':
      return `(NOT ${write(expr.operand)})`;
    case 'ReadFile':
      return expr.arguments[0].kind === 'Name'
        ? `ut_read_file(${write(expr.arguments[0])})`
        : `CAST(readfile(${write(expr.arguments[0])}) AS TEXT)`;
    case 'Call':
      return `(${writeQuery(helper, undefined, expr.arguments)})`;
    default:
      return `${streamOperations.get(expr.kind)[0]}(${expr.arguments.map(write).join(', ')})`;
  }
}

function writeQuery(query, helper, args) {
  const { types, steps } = query;
  const table = tag(query);
  const names = [...types.keys()];
  const columns = names.map((key) => column(types, key));
  const seed = query.input
    ? `ut_stream.t_${query.input}`
    : query.correlated
      ? 'CASE WHEN ut_stream.ut_pc >= 0 THEN ut_read_line() END'
      : 'ut_read_line()';
  const initial = names.map((_, i) =>
    query.literalArity && args?.[i]
      ? render(args[i], types)
      : query.name && i === 0
        ? seed
        : 'NULL'
  );
  const write = (value) => render(value, types, helper);
  const lines = [
    `WITH RECURSIVE ${table}(${['ut_pc', 'ut_row', ...columns].join(', ')}) AS (`,
    `  VALUES (${['0', 'NULL', ...initial].join(', ')})`,
  ];
  for (const [i, row] of steps.entries()) {
    const next = row.guard
      ? `CASE WHEN ${write(row.guard)} THEN ${i + 1} ELSE ${row.next} END`
      : row.next;
    const value = row.value && !row.key ? write(row.value) : undefined;
    const result =
      value && (!query.name || row.evaluate)
        ? `${row.fragment ? 'ut_write' : 'ut_emit'}(${value})`
        : (value ?? 'NULL');
    const updates = names.map((key, j) =>
      key === row.key ? write(row.value) : columns[j]
    );
    lines.push(
      `  UNION ALL SELECT ${[next, result, ...updates].join(', ')} FROM ${table} WHERE ut_pc = ${i}`
    );
  }
  lines.push(`) SELECT ut_row FROM ${table} WHERE ut_row IS NOT NULL`);
  return lines.join('\n');
}

export const writeStream = ({ main, helper }) => `${writeQuery(main, helper)};`;

function check(ok) {
  if (!ok) {
    throw new SyntaxError('Invalid SQLite input flow', 1);
  }
}

function consume(parser, tokens) {
  for (const token of tokens.split(' ')) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    parser.expect(token);
  }
}

function integer(parser, limit = flowLimit) {
  const token = parser.next();
  check(
    token.type === 'number' &&
      /^(?:0|[1-9]\d*)$/u.test(token.value) &&
      Number(token.value) <= limit
  );
  return Number(token.value);
}
const readLine = () => node('ReadLine', { arguments: [] });

function nested(parser, context) {
  check(!context.nested);
  const call = { nested: true };
  const helper = readQuery(parser, call);
  if (context.helper) {
    check(
      context.helper.literalArity === helper.literalArity &&
        writeQuery(context.helper) === writeQuery(helper)
    );
  }
  context.helper = helper;
  return node('Call', {
    callee: helper.name,
    arguments: call.args ?? [helper.input ? name(helper.input) : readLine()],
  });
}

function sizedArray(parser, context) {
  const literal = (value) => {
    const token = parser.next();
    check(token.type === 'text' && token.value === value);
  };
  parser.expect('(');
  literal('[%s]');
  consume(parser, ', rtrim ( replace ( hex ( zeroblob (');
  const key = parser.expectName().toLowerCase();
  check(key.startsWith('i_') && context.columns.has(key));
  consume(parser, ') ) ,');
  literal('00');
  parser.expect(',');
  literal('0,');
  consume(parser, ') ,');
  literal(',');
  consume(parser, ') )');
  return node('NewArray', {
    type: 'array',
    length: name(key.slice(2)),
    fill: number(0),
  });
}

function arrayOperation(parser, context, depth, id) {
  if (id === 'printf') {
    return sizedArray(parser, context);
  }
  parser.expect('(');
  if (id === 'json_array') {
    let length = 0;
    do {
      check(length < 64 && integer(parser) === 0);
      length++;
    } while (parser.accept(','));
    parser.expect(')');
    return node('NewArray', {
      type: 'array',
      length: number(length),
      fill: number(0),
    });
  }
  const array = parser.expectName().toLowerCase();
  check(context.columns.has(array));
  if (id === 'json_array_length') {
    check(array.startsWith('v_'));
    parser.expect(')');
    return node('Length', { array: name(array.slice(2)) });
  }
  check(
    array.startsWith('a_') || (id === 'json_extract' && array.startsWith('v_'))
  );
  consume(parser, ', printf (');
  const path = parser.next();
  check(path.type === 'text' && path.value === '$[%d]');
  parser.expect(',');
  let index;
  if (array.startsWith('a_') || parser.is('ut_random_below')) {
    index = expression(parser, context, depth + 1);
  } else if (parser.is('(')) {
    index = expression(parser, context, depth + 1);
    check(index.kind === 'Binary');
  } else if (parser.peek().type === 'number') {
    index = number(integer(parser, 63));
  } else {
    const key = parser.expectName().toLowerCase();
    check(key.startsWith('i_') && context.columns.has(key));
    index = name(key.slice(2));
  }
  parser.expect(')');
  if (id === 'json_extract') {
    parser.expect(')');
    return node('Index', { array: name(array.slice(2)), index });
  }
  parser.expect(',');
  const value = expression(parser, context, depth + 1);
  parser.expect(')');
  return node('IndexAssignment', { name: array.slice(2), index, value });
}

function readInput(parser, id) {
  if (id === 'ut_random_below') {
    parser.expect('(');
    const limit = number(integer(parser, 2147483647));
    parser.expect(')');
    return node('RandomBelow', { arguments: [limit], type: 'integer' });
  }
  if (id === 'json') {
    consume(parser, '( json_array (');
    const elements = [];
    do {
      check(elements.length < 64);
      elements.push(
        parser.peek().type === 'text'
          ? text(parser.next().value)
          : number(integer(parser, Number.MAX_SAFE_INTEGER))
      );
    } while (parser.accept(','));
    consume(parser, ') )');
    return node('ArrayLiteral', {
      elements,
      type: elements[0].kind === 'Text' ? 'array<text>' : 'array',
    });
  }
  if (id === 'coalesce') {
    consume(parser, '( : ut_arguments ,');
    const fallback = parser.next();
    check(fallback.type === 'text' && fallback.value === '[]');
    parser.expect(')');
    return node('ProcessArguments', { includeProgram: false });
  }
  if (id === 'ut_read_character') {
    consume(parser, '( )');
    return node('ReadCharacter', { arguments: [] });
  }
  if (id === 'ut_read_line') {
    consume(parser, '( )');
    return readLine();
  }
}

function operation(parser, context, depth) {
  const id = parser.expectName().toLowerCase();
  if (context.columns.has(id)) {
    return name(id.slice(2));
  }
  const input = readInput(parser, id);
  if (input) {
    return input;
  }
  if (
    [
      'printf',
      'json_array',
      'json_array_length',
      'json_extract',
      'json_set',
    ].includes(id)
  ) {
    return arrayOperation(parser, context, depth, id);
  }
  if (id === 'char') {
    parser.expect('(');
    const codes = [];
    do {
      check(codes.length < 64);
      const code = integer(parser, 0x10ffff);
      check(code < 0xd800 || code > 0xdfff);
      codes.push(code);
    } while (parser.accept(','));
    parser.expect(')');
    const value = String.fromCodePoint(...codes);
    check(usesChar(value));
    return text(value);
  }
  if (id === 'cast') {
    consume(parser, '( readfile (');
    check(parser.peek().type === 'text');
    const path = text(parser.next().value);
    consume(parser, ') as text )');
    return node('ReadFile', { arguments: [path] });
  }
  if (id === 'ut_join') {
    parser.expect('(');
    const parts = [];
    do {
      check(parts.length < 32);
      parts.push(expression(parser, context, depth + 1));
    } while (parser.accept(','));
    parser.expect(')');
    return node('Interpolation', { parts, type: 'text' });
  }
  const division = [...streamDivisions].find(([, fn]) => fn === id);
  if (division) {
    parser.expect('(');
    const left = expression(parser, context, depth + 1);
    parser.expect(',');
    const right = expression(parser, context, depth + 1);
    parser.expect(')');
    return node('Binary', { operator: division[0], left, right });
  }
  const op = [...streamOperations].find(([, spec]) => spec[0] === id);
  check(op);
  const args = op[1].slice(2).map((_, i) => {
    parser.expect(i ? ',' : '(');
    return expression(parser, context, depth + 1);
  });
  parser.expect(')');
  check(id !== 'ut_read_file' || args[0].kind === 'Name');
  return node(op[0], { arguments: args });
}

function expression(parser, context, depth = 0) {
  check(depth <= 32);
  if (parser.accept('(')) {
    if (parser.accept('not')) {
      const operand = expression(parser, context, depth + 1);
      parser.expect(')');
      return node('Unary', { operator: 'not', operand });
    }
    if (parser.is('with')) {
      const call = nested(parser, context);
      parser.expect(')');
      return call;
    }
    const left = expression(parser, context, depth + 1);
    const op = [...streamOperators].find(([, token]) => parser.is(token));
    check(op);
    parser.next();
    const right = expression(parser, context, depth + 1);
    parser.expect(')');
    return node('Binary', { operator: op[0], left, right });
  }
  if (parser.peek().type === 'text') {
    return text(parser.next().value);
  }
  if (parser.peek().type === 'number' || parser.is('-')) {
    const sign = parser.accept('-') ? -1 : 1;
    return number(sign * integer(parser, Number.MAX_SAFE_INTEGER));
  }
  return operation(parser, context, depth);
}

function readOutput(parser, context, row) {
  if (!parser.accept('null')) {
    row.fragment = parser.accept('ut_write');
    if (!context.nested || row.fragment) {
      consume(parser, row.fragment ? '(' : 'ut_emit (');
    }
    row.value = expression(parser, context);
    if (streamOperations.get(row.value.kind)?.[1] === 'nothing') {
      check(row.fragment);
      row.evaluate = true;
    }
    if (!context.nested || row.fragment) {
      check(!context.nested || row.evaluate);
      parser.expect(')');
    }
  }
}

function transition(parser, context, table, index) {
  consume(parser, 'all select');
  const row = {};
  if (parser.accept('case')) {
    parser.expect('when');
    row.guard = expression(parser, context);
    parser.expect('then');
    check(integer(parser) === index + 1);
    parser.expect('else');
  }
  row.next = integer(parser);
  if (row.guard) {
    parser.expect('end');
  }
  parser.expect(',');
  readOutput(parser, context, row);
  for (const id of context.columns) {
    parser.expect(',');
    if (!parser.accept(id)) {
      check(!row.value);
      row.key = id.slice(2);
      row.value = expression(parser, context);
      if (row.value.kind === 'IndexAssignment') {
        check(row.value.name === row.key);
      }
    }
  }
  check(!row.guard || !row.value);
  consume(parser, `from ${table} where ut_pc =`);
  check(integer(parser) === index);
  return row;
}

const typeOf = (tag_) =>
  ({ i: 'integer', t: 'text', a: 'array', v: 'array<text>' })[tag_];
function readLiteralSeed(parser, context, i) {
  if (!context.nested || i !== (context.args?.length ?? 0)) {
    return false;
  }
  if (parser.peek().type === 'text') {
    (context.args ??= []).push(text(parser.next().value));
    return true;
  }
  if (
    i > 0 &&
    (parser.peek().type === 'number' || parser.peek().value === '-')
  ) {
    const sign = parser.accept('-') ? -1 : 1;
    context.args.push(number(sign * integer(parser, Number.MAX_SAFE_INTEGER)));
    return true;
  }
  return false;
}

function readSeeds(parser, context, types) {
  let correlated = false;
  let input;
  for (let i = 0; i < types.size; i++) {
    consume(parser, ',');
    if (readLiteralSeed(parser, context, i)) {
      continue;
    }
    if (context.nested && i === 0) {
      if (parser.accept('ut_stream')) {
        parser.expect('.');
        const col = parser.expectName().toLowerCase();
        check(/^t_[a-z][a-z0-9_]*$/u.test(col));
        input = col.slice(2);
        continue;
      }
      correlated = parser.accept('case');
      if (correlated) {
        consume(parser, 'when ut_stream . ut_pc >=');
        check(integer(parser) === 0);
        parser.expect('then');
      }
      consume(parser, 'ut_read_line ( )');
      if (correlated) {
        parser.expect('end');
      }
    } else {
      parser.expect('null');
    }
  }
  parser.expect(')');
  return { correlated, input };
}

function readQuery(parser, context) {
  consume(parser, 'with recursive');
  const table = parser.expectName().toLowerCase();
  check(
    context.nested
      ? /^fn_[it]_[a-z][a-z0-9_]*$/u.test(table)
      : table === 'ut_stream'
  );
  consume(parser, '( ut_pc , ut_row');
  const types = new Map();
  context.columns = new Set();
  while (parser.accept(',')) {
    const id = parser.expectName().toLowerCase();
    check(
      types.size < streamColumns &&
        /^[itav]_[a-z][a-z0-9_]*$/u.test(id) &&
        !types.has(id.slice(2))
    );
    types.set(id.slice(2), typeOf(id[0]));
    context.columns.add(id);
  }
  consume(parser, ') as ( values (');
  check(integer(parser) === 0);
  consume(parser, ', null');
  const { correlated, input } = readSeeds(parser, context, types);
  const steps = [];
  for (;;) {
    while (parser.peek().type === 'newline') {
      parser.next();
    }
    if (!parser.accept('union')) {
      break;
    }
    check(steps.length < flowLimit);
    steps.push(transition(parser, context, table, steps.length));
  }
  consume(parser, `) select ut_row from ${table} where ut_row is not null`);
  const signature = context.nested
    ? {
        name: table.slice(5).replaceAll('__', '-'),
        literalArity: context.args?.length ?? 0,
        correlated,
        input,
        returnType: typeOf(table[3]),
      }
    : {};
  return { types, steps, ...signature };
}

function liftHelper(helper) {
  const [[key, type] = [], ...rest] = helper.types;
  check(type === 'text');
  const parameters = [{ name: key, type }];
  for (const [name, type] of rest.slice(
    0,
    Math.max(0, helper.literalArity - 1)
  )) {
    check(['integer', 'text'].includes(type));
    parameters.push({ name, type });
  }
  const body = readFlowBlock(helper, helper.types, true);
  body.statements = liftEach(body.statements, 'text');
  return node('Function', {
    name: helper.name,
    returnType: helper.returnType,
    parameters,
    body,
  });
}

export function readStream(parser) {
  const context = {};
  const main = readQuery(parser, context);
  parser.expect(';');
  const { helper } = context;
  try {
    const functions = helper ? [liftHelper(helper)] : [];
    const body = readFlowBlock(main, main.types);
    body.statements = liftEach(body.statements, 'text');
    const plan = planStream({ functions, main: body });
    check(plan && writeStream(plan) === writeStream({ main, helper }));
    const statements = [...functions, ...body.statements];
    parser.flowItems = statements.length;
    return node('Statements', { statements });
  } catch (error) {
    if (error instanceof RangeError) {
      throw new SyntaxError('Invalid SQLite input transitions', 1);
    }
    throw error;
  }
}
