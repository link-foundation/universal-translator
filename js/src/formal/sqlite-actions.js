// The two writers and readers share SQL token patterns. Repeated slots
// must refer to the same value, including every subquery in destructive reads.
import patterns from '../../../data/runtime/sqlite-actions.json' with { type: 'json' };
import { actions } from '../meta/sqlite-actions.js';
import { block, name, node, number, text } from '../meta/tree.js';
import { SyntaxError } from './lexer.js';
import { realText } from './numbers.js';
const identifier = (value) => value.replaceAll('-', '_');
function render(value) {
  if (typeof value === 'string') {
    return identifier(value);
  }
  if (Array.isArray(value)) {
    if (value.some((v) => v.kind !== 'Number')) {
      return value.map(render).join(' || ');
    }
    return value.map(render).join(' , ');
  }
  if (value.kind === 'CollectionCall') {
    return `( SELECT count ( * ) FROM ${
      value.operation.split('-')[0]
    }_${identifier(value.arguments[0].name)} )`;
  }
  if (value.kind === 'Name') {
    return `( SELECT value FROM v_${identifier(value.name)} )`;
  }
  if (value.kind === 'Number') {
    return value.type === 'real' ? realText(value.value) : String(value.value);
  }
  if (value.kind === 'Boolean') {
    return value.value ? 'TRUE' : 'FALSE';
  }
  return `'${value.value.replaceAll("'", "''")}'`;
}
function tables(plan) {
  return plan
    .filter(
      ({ op }) =>
        op.endsWith('-create') ||
        [
          'true',
          'false',
          'text',
          'array',
          'integer',
          'real',
          'ReadFile',
          'ReadFilePrint',
          'ReadFileLines',
          'ReadFileLinesReverse',
        ].includes(op)
    )
    .map(
      ({ op, c }) =>
        `${op.endsWith('-create') ? op.split('-')[0] : op.startsWith('ReadFile') ? 'file' : 'v'}_${identifier(c)}`
    );
}
export function writeActions(plan) {
  return [
    'SAVEPOINT ut_script;',
    ...plan.map((a) =>
      patterns[a.op].replace(/@([a-z])/gu, (_, key) => render(a[key]))
    ),
    ...tables(plan).map((t) => `DROP TABLE ${t};`),
    'RELEASE ut_script;',
  ].join('\n');
}

function match(p, op, pattern) {
  let offset = 0;
  const action = { op };
  const take = (token) => {
    if (!p.is(token, offset)) {
      return false;
    }
    offset++;
    return true;
  };
  const binding = (prefix) => {
    const value = p.peek(offset).value.toLowerCase();
    if (!value.startsWith(prefix) || !take(value)) {
      return;
    }
    return value.slice(prefix.length);
  };
  const signed = () => {
    const sign = take('-') ? -1 : 1;
    const token = p.peek(offset++);
    if (token.type === 'number' && /^\d+$/u.test(token.value)) {
      return number(sign * Number(token.value));
    }
  };
  function arraySlot() {
    const values = [];
    do {
      const v = signed();
      if (!v || values.length >= 64) {
        return;
      }
      values.push(v);
    } while (take(','));
    return values;
  }
  function parts() {
    const result = [];
    do {
      if (result.length >= 32) {
        return;
      }
      if (p.peek(offset).type === 'text') {
        result.push(text(p.peek(offset++).value));
      } else if (p.is('value', offset + 2)) {
        const part = slot('', 'v');
        if (!part) {
          return;
        }
        result.push(part);
      } else {
        if (!['(', 'select', 'count', '(', '*', ')', 'from'].every(take)) {
          return;
        }
        const type = p.peek(offset).value.split('_')[0].toLowerCase();
        if (!['map', 'stack', 'queue'].includes(type)) {
          return;
        }
        const c = binding(`${type}_`);
        if (!c || !take(')')) {
          return;
        }
        result.push(call(`${type}-size`, [name(c)], 'integer'));
      }
    } while (take('||'));
    return result;
  }
  function scalarSlot(key) {
    if (key !== 'f' && (p.is('true', offset) || p.is('false', offset))) {
      return node('Boolean', { value: p.is('true', offset++) });
    }
    const sign = take('-') ? -1 : 1;
    const token = p.peek(offset++);
    if (token.type !== 'number') {
      return;
    }
    const value = sign * Number(token.value);
    if (realText(Math.abs(value)) === token.value) {
      return { ...number(value), type: 'real' };
    }
    if (key !== 'f' && /^\d+$/u.test(token.value)) {
      return number(value);
    }
  }
  function slot(prefix, key) {
    if (
      key === 'f' ||
      (['l', 'r'].includes(key) &&
        !p.is('(', offset) &&
        p.peek(offset).type !== 'text')
    ) {
      return scalarSlot(key);
    }
    if (key === 'p') {
      return parts();
    }
    if (prefix) {
      return binding(prefix);
    }
    if (key === 'n' || key === 'm') {
      return signed();
    }
    if (key === 'a') {
      return arraySlot();
    }
    return referenceOrText(key);
  }
  function referenceOrText(key) {
    if (key !== 'k' && key !== 'j' && take('(')) {
      if (!take('select') || !take('value') || !take('from')) {
        return;
      }
      const keyName = binding('v_');
      return keyName && take(')') ? name(keyName) : undefined;
    }
    const token = p.peek(offset++);
    if (token.type === 'text') {
      return text(token.value);
    }
  }
  for (const word of pattern.split(' ')) {
    const [prefix, key] = word.split('@');
    if (key) {
      const value = slot(prefix, key);
      if (
        !value ||
        (action[key] && JSON.stringify(action[key]) !== JSON.stringify(value))
      ) {
        return;
      }
      action[key] = value;
    } else if (word.startsWith("'")) {
      const token = p.peek(offset++);
      if (token.type !== 'text' || token.value !== word.slice(1, -1)) {
        return;
      }
    } else if (/^\d+$/u.test(word)) {
      const token = p.peek(offset++);
      if (token.type !== 'number' || token.value !== word) {
        return;
      }
    } else if (!take(word)) {
      return;
    }
  }
  for (let i = 0; i < offset; i++) {
    p.next();
  }
  return action;
}
const declare = (name, type, value) =>
  node('Declaration', { name, type, value, mutable: false });
const print = (value) => node('Print', { value, newline: true });
const call = (operation, args, type) =>
  node('CollectionCall', { operation, arguments: args, type });
function liftGuard({ op, c, k, n, p }) {
  if (op === 'map-missing-output') {
    const condition = node('Unary', {
      operator: 'not',
      operand: call('map-has', [name(c), k], 'boolean'),
    });
    return [
      node('If', {
        condition,
        then: block([print(node('Interpolation', { parts: p }))]),
      }),
    ];
  }
  if (op === 'stack-push-at-size') {
    const condition = node('Binary', {
      operator: 'equal',
      left: call('stack-size', [name(c)], 'integer'),
      right: n,
    });
    return [
      node('If', {
        condition,
        then: block([
          node('Evaluate', {
            expression: call('stack-push', [name(c), k], 'nothing'),
          }),
        ]),
      }),
    ];
  }
}
function liftFile({ op, c, k, j, y }) {
  if (op === 'ReadFilePrint') {
    return [
      declare(c, 'text', node('ReadFile', { arguments: [k] })),
      print(name(c)),
    ];
  }
  if (op === 'ReadFile') {
    return [
      declare(c, 'text', node(op, { arguments: [k] })),
      node('Evaluate', {
        expression: node('WriteFile', { arguments: [j, name(c)] }),
      }),
    ];
  }
  if (op === 'ReadFileLinesReverse') {
    const counter = (operator, value) =>
      node('Binary', { operator, left: name(y), right: number(value) });
    const update = node('Assignment', {
      name: y,
      operator: '=',
      value: counter('subtract', 1),
    });
    const access = node('Index', { array: name(c), index: name(y) });
    return [
      declare(c, 'array<text>', node('ReadFileLines', { arguments: [k] })),
      {
        ...declare(y, 'integer', node('Length', { array: name(c) })),
        mutable: true,
      },
      node('While', {
        condition: counter('greater', 0),
        body: block([update, print(access)]),
      }),
    ];
  }
  if (op === 'ReadFileLines') {
    return [
      declare(c, 'array<text>', node(op, { arguments: [k] })),
      node('ForEach', {
        variable: y,
        array: name(c),
        body: block([print(name(y))]),
      }),
    ];
  }
}
function liftProjection({ op, v, w, n, m }) {
  if (op === 'not') {
    return [print(node('Unary', { operator: 'not', operand: v }))];
  }
  if (op === 'Length') {
    return [print(node('Length', { array: v }))];
  }
  return [print(node(op, { arguments: [v, w, n, m].filter(Boolean) }))];
}
function lift(action) {
  if (/^(?:scalar|whole)-/u.test(action.op)) {
    const operator = action.op.split('-')[1];
    return [
      print(
        operator === 'negate'
          ? node('Unary', { operator, operand: action.l })
          : node('Binary', { operator, left: action.l, right: action.r })
      ),
    ];
  }
  return liftAction(action);
}
function liftAction(action) {
  const { op, c, k, n, v, x, y, a } = action;
  if (['map-missing-output', 'stack-push-at-size'].includes(op)) {
    return liftGuard(action);
  }
  if (op === 'Interpolation') {
    return [print(node(op, { parts: action.p }))];
  }
  if (op === 'stack-pop-text') {
    return [print(call('stack-pop', [name(c)], 'text'))];
  }
  if (op.startsWith('ReadFile')) {
    return liftFile(action);
  }
  if (op === 'TextCharacters') {
    const value = node('Interpolation', { parts: [name(y), name(c)] });
    const update = node('Assignment', { name: c, operator: '=', value });
    return [
      declare(x, 'array<text>', node(op, { arguments: [v] })),
      node('ForEach', { variable: y, array: name(x), body: block([update]) }),
      print(name(c)),
    ];
  }
  if (op === 'array') {
    return [declare(c, op, node('ArrayLiteral', { elements: a }))];
  }
  if (['real', 'text', 'integer'].includes(op)) {
    return [declare(c, op, k ?? n ?? action.f)];
  }
  if (['true', 'false'].includes(op)) {
    return [declare(c, 'boolean', node('Boolean', { value: op === 'true' }))];
  }
  if (v) {
    return liftProjection(action);
  }
  if (op.endsWith('-create')) {
    const type = op.split('-')[0];
    return [declare(c, type, call(op, [], type))];
  }
  if (op === 'map-keys') {
    const parts = [name(y), k, call('map-get', [name(c), name(y)], 'integer')];
    return [
      declare(x, 'array<text>', call(op, [name(c)], 'array<text>')),
      node('ForEach', {
        variable: y,
        array: name(x),
        body: block([print(node('Interpolation', { parts }))]),
      }),
    ];
  }
  const args = [name(c), k, n].filter(Boolean);
  return n
    ? [node('Evaluate', { expression: call(op, args, 'nothing') })]
    : [print(call(op, args, 'integer'))];
}
export function readActions(p) {
  const invalid = () => {
    throw new SyntaxError('Invalid SQLite action script', p.peek().line);
  };
  p.expect('savepoint');
  p.expect('ut_script');
  p.expect(';');
  const statements = [];
  const operations = [];
  p.skipSeparators();
  while (!p.is('drop') && !p.is('release')) {
    let action;
    for (const [op, pattern] of Object.entries(patterns)) {
      action = match(p, op, pattern);
      if (action) {
        break;
      }
    }
    if (!action || statements.length >= 256) {
      invalid();
    }
    statements.push(...lift(action));
    operations.push(action.op);
    p.skipSeparators();
  }
  const plan = actions(statements);
  if (
    !plan ||
    plan.length !== operations.length ||
    plan.some((action, i) => action.op !== operations[i])
  ) {
    invalid();
  }
  for (const table of tables(plan)) {
    p.expect('drop');
    p.expect('table');
    p.expect(table);
    p.expect(';');
    p.skipSeparators();
  }
  p.expect('release');
  p.expect('ut_script');
  p.expect(';');
  p.skipSeparators();
  if (p.peek().type !== 'end') {
    invalid();
  }
  p.fileItems = statements.length;
  return node('Statements', { statements });
}
