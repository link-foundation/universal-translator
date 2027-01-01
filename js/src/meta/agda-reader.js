import data from '../../../data/runtime/agda-equations.json' with { type: 'json' };
import { readSelection } from './agda-selection.js';
import { node, block, rewrite, walk } from './tree.js';
import {
  application,
  numeric,
  expressionHelpers,
  chunks,
  commandLine,
  runtimeFeatures,
  growth,
  itemGrowth,
  byteStream,
  characterInput,
  filesystem,
  booleanComparison,
  floorDivision,
  predicates,
  libraryPrefixes,
  network,
  random,
} from './agda-equations.js';
import {
  inheritOrigin,
  sourceLocator,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';
import { sourceTree } from '../translation/source-syntax.js';

const byName = (table) =>
  new Map(Object.entries(table).map(([k, v]) => [v, k]));
const types = byName(data.types);
const operators = byName(data.ops);
const calls = new Map(
  Object.entries(data.calls).map(([k, [id, count]]) => [id, { k, count }])
);
function expect(value) {
  if (!value) {
    throw new Error('Invalid Agda action');
  }
  return value;
}
function name(token, prefixName = 'v') {
  expect(
    typeof token === 'string' &&
      token.startsWith(`${prefixName}-`) &&
      /^[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$/u.test(token.slice(2))
  );
  return token.slice(2).replaceAll('-', '_');
}
function arity(term, n) {
  expect(Array.isArray(term) && term.length === n + 1);
}
function lambda(term) {
  arity(term, 3);
  expect(term[0] === 'λ' && term[2] === '→');
  return name(term[1]);
}
function list(term, read) {
  const values = [];
  while (term !== 'empty') {
    arity(term, 2);
    expect(term[0] === 'cons');
    values.push(read(term[1]));
    term = term[2];
  }
  return values;
}
function arrayElements(term) {
  if (term[0] !== 'joinChunks') {
    return list(term, expression);
  }
  arity(term, 2);
  return arrayElements(term[1]).concat(arrayElements(term[2]));
}
function shown(term) {
  arity(term, 1);
  expect(['asInt', 'asDecimal', 'asBool', 'asText'].includes(term[0]));
  return expression(term[1]);
}
function number(term) {
  arity(term, 1);
  expect(
    ['pos', 'negsuc'].includes(term[0]) && /^(?:0|[1-9][0-9]*)$/u.test(term[1])
  );
  const n = Number(term[1]);
  return node('Number', {
    value: term[0] === 'pos' ? n : -1 - n,
    type: 'integer',
  });
}
function decimal(term) {
  const negative = Array.isArray(term);
  if (negative) {
    arity(term, 1);
    expect(term[0] === 'primFloatNegate');
  }
  const value = negative ? term[1] : term;
  expect(/^\d+\.\d+$/u.test(value));
  return node('Number', {
    value: Number(value) * (negative ? -1 : 1),
    type: 'real',
  });
}
function operand(term, real) {
  if (term[0] === 'toFloat') {
    arity(term, 1);
    expect(real);
    const value = expression(term[1]);
    expect(
      !['Boolean', 'Text'].includes(value.kind) &&
        (!value.type || value.type === 'integer')
    );
    return inheritOrigin({ ...value, type: 'integer' }, value);
  }
  return expression(term);
}
function call(term) {
  const [head, ...args] = term;
  if (head.startsWith('c-')) {
    return node('ObjectConstruction', {
      className: name(head, 'c'),
      arguments: args.map(expression),
    });
  }
  if (head.startsWith('f-')) {
    return node('Call', {
      callee: name(head, 'f'),
      arguments: args.map(expression),
    });
  }
  if (head === 'notEqualB' || head === 'equalB') {
    arity(term, 2);
    return node('Binary', {
      operator: head.slice(0, -1),
      left: { ...expression(args[0]), type: 'boolean' },
      right: { ...expression(args[1]), type: 'boolean' },
    });
  }
  if (operators.has(head)) {
    arity(term, 2);
    return node('Binary', {
      operator: operators.get(head).replace(/-real$/u, ''),
      left: operand(args[0], head.endsWith('F')),
      right: operand(args[1], head.endsWith('F')),
    });
  }
  if (head === 'programArguments') {
    arity(term, 0);
    return node('ProcessArguments', { includeProgram: true });
  }
  const { k, count } = expect(calls.get(head));
  arity(term, count);
  if (k === 'ProcessArguments') {
    return node(k, { includeProgram: false });
  }
  const values = args.map(expression);
  return k.includes('-')
    ? node('CollectionCall', { operation: k, arguments: values })
    : node(k, { arguments: values });
}
function expression(term) {
  if (term === 'empty' || term[0] === 'cons' || term[0] === 'joinChunks') {
    return node('ArrayLiteral', { elements: arrayElements(term) });
  }
  expect(Array.isArray(term) && typeof term[0] === 'string');
  const [head, a] = term;
  switch (head) {
    case 'integer':
      arity(term, 1);
      return number(a);
    case 'decimal':
      arity(term, 1);
      return decimal(a);
    case 'string':
      arity(term, 1);
      expect(a.startsWith('"'));
      return node('Text', { value: JSON.parse(a) });
    case 'negateF':
    case 'negateI':
      arity(term, 1);
      return node('Unary', { operator: 'negate', operand: expression(a) });
    case 'notB':
      arity(term, 1);
      return node('Unary', { operator: 'not', operand: expression(a) });
    case 'boolean':
      arity(term, 1);
      expect(['true', 'false'].includes(a));
      return node('Boolean', { value: a === 'true' });
    default:
      return applicationValue(term);
  }
}
function applicationValue(term) {
  const [head, a, b] = term;
  switch (head) {
    case 'getField':
      arity(term, 2);
      expect(a === 'self');
      return node('ObjectFieldRead', {
        object: node('ObjectSelf'),
        property: memberName(b),
      });
    case 'runMethod':
    case 'readMethod':
      arity(term, 3);
      return node('MethodCall', {
        object: expression(a),
        property: memberName(b),
        arguments: list(term[3], expression),
      });
    case 'fetch':
      arity(term, 1);
      return inheritOrigin(node('Name', { name: name(a) }), term);
    case 'interpolate':
      arity(term, 1);
      return node('Interpolation', { parts: list(a, shown) });
    case 'lengthOf':
      arity(term, 1);
      return node('Length', { array: expression(a) });
    case 'fill':
      arity(term, 2);
      return node('NewArray', { length: expression(a), fill: expression(b) });
    case 'indexOf':
      arity(term, 2);
      return node('Index', { array: expression(a), index: expression(b) });
    case 'callback':
    case 'worker':
      arity(term, 1);
      return node('FunctionReference', { name: name(a, 'f') });
    case 'invoke':
      arity(term, 2);
      return node('Invoke', {
        target: expression(a),
        arguments: [expression(b)],
      });
    case 'closure':
      arity(term, 1);
      return node('Lambda', {
        parameters: [lambda(a)],
        body: expression(a[3]),
      });
    default:
      return call(term);
  }
}
function conditional(term) {
  const [head, a, b, c] = term;
  arity(term, head === 'branch' ? 3 : 2);
  return node('If', {
    condition: expression(a),
    then: body(b),
    ...(c ? { otherwise: body(c) } : {}),
  });
}

function output(head, term) {
  arity(term, 1);
  const value = shown(term[1]);
  const error = head === 'errorLine' || head === 'errorWrite';
  let newline = head === 'line' || head === 'errorLine';
  if (
    error &&
    !newline &&
    value.kind === 'Text' &&
    value.value.endsWith('\n')
  ) {
    value.value = value.value.slice(0, -1);
    newline = true;
  }
  return node(error ? 'PrintError' : 'Print', { value, newline });
}
const outputs = new Set(['line', 'write', 'errorLine', 'errorWrite']);
function mutation(term) {
  const [head, a, b, c] = term;
  switch (head) {
    case 'assign':
      arity(term, 2);
      return node('Assignment', {
        name: name(a),
        operator: '=',
        value: expression(b),
      });
    case 'appendItem':
    case 'appendInt':
      arity(term, 2);
      return node('ArrayAppend', {
        array: node('Name', { name: name(a) }),
        value: expression(b),
      });
    case 'replace':
      arity(term, 3);
      return node('IndexAssignment', {
        name: name(a),
        index: expression(b),
        value: expression(c),
      });
  }
}
function statement(term) {
  if (['assign', 'appendInt', 'appendItem', 'replace'].includes(term[0])) {
    return mutation(term);
  }
  const [head, a, b, c] = term;
  if (['stopLoop', 'skipRest'].includes(head)) {
    arity(term, 1);
    expect(a === 'unit');
    return node('LoopControl', {
      action: head === 'stopLoop' ? 'break' : 'continue',
    });
  }
  if (outputs.has(head)) {
    return output(head, term);
  }
  switch (head) {
    case 'setField':
      arity(term, 3);
      expect(a === 'self');
      return node('ObjectFieldWrite', {
        object: node('ObjectSelf'),
        property: memberName(b),
        value: expression(c),
      });

    case 'effect':
      arity(term, 1);
      return node('Evaluate', { expression: expression(a) });
    case 'yield':
      arity(term, 1);
      return node('Return', a === 'unit' ? {} : { value: expression(a) });
    case 'branch':
    case 'whenTrue':
      return conditional(term);
    case 'while':
      arity(term, 2);
      return node('While', { condition: expression(a), body: body(b) });
    case 'each':
      arity(term, 3);
      return node('ForEach', {
        type: expect(types.get(a)),
        variable: lambda(c),
        array: expression(b),
        body: body(c[3]),
      });
    case 'counting':
      arity(term, 3);
      return node('CountingLoop', {
        variable: lambda(c),
        start: expression(a),
        end: expression(b),
        body: body(c[3]),
      });
    default:
      throw new Error('Unexpected Agda statement');
  }
}
function comment(text) {
  expect(!/\n(?! {4}-- )/u.test(text));
  return node('Comment', { text: text.replaceAll('\n    -- ', '\n') });
}

function body(term) {
  const statements = [];
  while (term !== 'done') {
    if (term[0].startsWith('-- ')) {
      arity(term, 1);
      statements.push(inheritOrigin(comment(term[0].slice(3)), term));
      term = term[1];
    } else if (term[0] === 'local') {
      arity(term, 3);
      statements.push(
        node('Declaration', {
          name: lambda(term[3]),
          type: expect(types.get(term[1])),
          value: expression(term[2]),
        })
      );
      term = term[3][3];
    } else {
      arity(term, 2);
      expect(term[0] === 'next');
      if (term[1][0] === 'next') {
        let group = term[1];
        while (group !== 'done') {
          arity(group, 2);
          expect(group[0] === 'next' && outputs.has(group[1][0]));
          statements.push(statement(group[1]));
          group = group[2];
        }
      } else {
        statements.push(statement(term[1]));
      }
      term = term[2];
    }
  }
  return block(statements);
}
function equation(signature, line, locate, offset) {
  const [fn, sig] = signature.trim().split(' : ');
  const parts = sig.split(' → ').map((t) => {
    expect(t.startsWith('IO '));
    return expect(types.get(t.slice(3)));
  });
  const returnType = parts.pop();
  const [lhs, ...rhs] = line.trim().split(' = ');
  const [f, ...args] = lhs.split(' ');
  expect(f === fn && args.length === parts.length);
  const expressionText = rhs.join(' = ');
  const code = application(
    expressionText,
    locate,
    offset + line.trimEnd().length - expressionText.length
  );
  if (fn.startsWith('c-')) {
    return classDefinition(fn, args, parts, returnType, code);
  }
  arity(code, 1);
  expect(code[0] === (returnType === 'nothing' ? 'execute' : 'valueOf'));
  let tail = code[1];
  const parameters = args.map((arg, i) => {
    const key = name(arg, 'a');
    arity(tail, 3);
    expect(
      tail[0] === 'local' &&
        types.get(tail[1]) === parts[i] &&
        tail[2] === arg &&
        lambda(tail[3]) === key
    );
    tail = tail[3][3];
    return { name: key, type: parts[i] };
  });
  return node('Function', {
    name: name(fn, 'f'),
    parameters,
    returnType,
    body: body(tail),
    comments: [],
  });
}
function readRuntime(rest) {
  const flags = { cli: rest.startsWith(commandLine) };
  if (flags.cli) {
    rest = rest.slice(commandLine.length);
  }
  const beforeAppend = rest;
  if (rest.startsWith(growth)) {
    rest = rest.slice(growth.length);
  }
  if (rest.startsWith(itemGrowth)) {
    rest = rest.slice(itemGrowth.length);
  }
  const append = beforeAppend.slice(0, beforeAppend.length - rest.length);
  for (const [key, body] of Object.entries({
    floorDivision,
    predicates,
    booleanComparison,
    byteStream,
    characterInput,
    filesystem,
    random,
  })) {
    flags[key] = rest.startsWith(body);
    if (flags[key]) {
      rest = rest.slice(body.length);
    }
  }
  const start = rest;
  const hasNumeric = rest.startsWith(numeric);
  if (hasNumeric) {
    rest = rest.slice(numeric.length);
  }
  if (rest.startsWith(chunks)) {
    rest = rest.slice(chunks.length);
  }
  const helpers = start.slice(0, start.length - rest.length);
  const hasNetwork = rest.startsWith(network);
  if (hasNetwork) {
    rest = rest.slice(network.length);
  }
  expect(rest.length <= 64001);
  const needed = expressionHelpers(rest);
  expect(append === needed.append && helpers === needed.expressions);
  return { rest, flags, hasNetwork };
}
export function readAgda(source, target) {
  if (target !== 'agda') {
    return;
  }
  const normalized = source.replaceAll('\r\n', '\n');
  const library = libraryPrefixes.find((entry) => normalized.startsWith(entry));
  if (!library) {
    return readSelection(source);
  }
  const { rest, flags, hasNetwork } = readRuntime(
    normalized.slice(library.length)
  );
  expect(rest.length <= 64001);
  const locate = sourceLocator(source);
  // Match the runtime with LF, then read the original equation bytes.
  const first =
    normalized.slice(0, normalized.length - rest.trimStart().length).split('\n')
      .length - 1;
  const bodyText = source.split('\n').slice(first).join('\n');
  const items = readEquations(
    bodyText,
    source.length - bodyText.length,
    locate,
    flags.cli
  );
  const needed = runtimeFeatures(items);
  // Older writers included this library for names such as "send".
  expect(!needed.network || hasNetwork);
  expect(Object.keys(flags).every((key) => flags[key] === needed[key]));
  // The AST keeps one comment and its full range. Give the line-oriented
  // CST a lexical view for each physical comment in that range.
  const commentLines = [];
  walk(items, (item) => {
    const origin = sourceOrigin(item);
    if (item.kind === 'Comment' && origin?.lines.length > 1) {
      for (const line of origin.lines) {
        commentLines.push(
          withOrigin(node('Comment'), { source, lines: [line] })
        );
      }
    }
  });
  return { ...sourceTree(source, target, { items, commentLines }), items };
}

function readEquations(bodyText, offset, locate, cli) {
  const lines = bodyText.trimEnd().split(/\n(?! {4})/u);
  const take = () => {
    const line = lines.shift();
    offset += line.length + 1;
    return line.replace(/\r$/u, '');
  };
  const declarations = [];
  while (lines[0]?.startsWith('-- ')) {
    const position = offset;
    const line = take();
    declarations.push(
      withOrigin(
        comment(line.slice(3)),
        locate(position, position + line.length)
      )
    );
  }
  if (declarations.length) {
    expect(take() === '');
    declarations.push(node('Blank'));
  }
  if (lines[0].trimEnd() === '{-# NON_TERMINATING #-}') {
    expect(take() && take() === 'mutual');
    while (lines[0]?.trimEnd()) {
      const position = offset;
      const signature = take();
      if (signature.startsWith('  -- ')) {
        declarations.push(
          withOrigin(
            comment(signature.slice(5)),
            locate(position + 2, position + signature.length)
          )
        );
        expect(lines[0]?.trimEnd());
        continue;
      }
      const start = offset;
      declarations.push(equation(signature, take(), locate, start));
    }
    if (cli === undefined) {
      expect(
        !lines.length && declarations.some((item) => item.kind === 'Function')
      );
      return declarations;
    }
    expect(take() === '');
  }
  expect(
    lines.length === 2 &&
      lines[0].trimEnd() === 'main : IO ⊤' &&
      lines[1].startsWith('main = ')
  );
  take();
  const main = application(lines[0].slice(7), locate, offset + 7);
  arity(main, 1);
  expect(main[0] === (cli ? 'executeStatus' : 'execute'));
  return [...declarations, ...body(main[1]).statements];
}

// Recognize only complete applications or a complete mutual block. Pure
// syntax, including parenthesized arithmetic, stays with the usual reader.
export function readAgdaFragment(source) {
  if (source.length > 64001) {
    return undefined;
  }
  const locate = sourceLocator(source);
  try {
    if (source.trimStart().startsWith('(')) {
      const term = application(source, locate);
      const main =
        ['next', 'local'].includes(term[0]) || term[0].startsWith('-- ')
          ? body(term)
          : block([node('Evaluate', { expression: expression(term) })]);
      return rewrite(main, (item) => {
        const branch = item.otherwise?.statements;
        if (
          item.kind === 'If' &&
          branch?.length === 1 &&
          branch[0].kind === 'If'
        ) {
          item.otherwise = branch[0];
        }
        return item;
      }).statements;
    }
    if (source.includes('{-# NON_TERMINATING #-}')) {
      return readEquations(source, 0, locate);
    }
  } catch {
    // Allow the regular Agda parser to diagnose malformed input.
  }
  return undefined;
}

function memberName(token) {
  const key = JSON.parse(token);
  return name(`m-${key}`, 'm');
}
function method(term) {
  arity(term, 2);
  expect(term[0] === 'method');
  const fn = term[2];
  arity(fn, 4);
  expect(fn.slice(0, 4).join(' ') === 'λ self params →');
  let tail = fn[4];
  const parameters = [];
  while (tail[0] === 'parameter') {
    arity(tail, 3);
    arity(tail[2], 1);
    expect(
      tail[1] === 'params' &&
        tail[2][0] === 'pos' &&
        tail[2][1] === String(parameters.length)
    );
    parameters.push({ name: lambda(tail[3]) });
    tail = tail[3][3];
  }
  return node('InstanceMethod', {
    name: memberName(term[1]),
    parameters,
    body: body(tail),
    comments: [],
  });
}
function classDefinition(fn, args, parts, result, code) {
  arity(code, 2);
  expect(
    code[0] === 'build' &&
      result === 'class-instance' &&
      parts.every((t) => t === 'integer')
  );
  const parameters = args.map((a) => name(a, 'a'));
  let table = code[1];
  const fields = args.map((arg, i) => {
    arity(table, 3);
    expect(table[0] === 'initialize' && table[2] === arg);
    const field = node('RecordField', {
      name: memberName(table[1]),
      parameter: parameters[i],
    });
    table = table[3];
    return field;
  });
  expect(table === 'newMap');
  const methods = [];
  let tail = code[2];
  while (tail !== '[]') {
    arity(tail, 2);
    expect(tail[0] === 'member');
    methods.push(method(tail[1]));
    tail = tail[2];
  }
  return node('ClassDefinition', {
    name: name(fn, 'c'),
    parameters,
    fields,
    methods,
    hasConstructor: true,
    constructorComments: [],
    comments: [],
  });
}
