// The two writers and readers share SQL token patterns. Repeated slots
// must refer to the same value, including every subquery in destructive reads.
import patterns from '../../../data/runtime/sqlite-actions.json' with { type: 'json' };
import { actions } from '../meta/sqlite-actions.js';
import { block, name, node, number, text } from '../meta/tree.js';
import { SyntaxError } from './lexer.js';
const identifier = (value) => value.replaceAll('-', '_');
function render(value) {
  if (typeof value === 'string') {
    return identifier(value);
  }
  if (Array.isArray(value)) {
    return value.map(render).join(' , ');
  }
  if (value.kind === 'Name') {
    return `( SELECT value FROM v_${identifier(value.name)} )`;
  }
  if (value.kind === 'Number') {
    return String(value.value);
  }
  return `'${value.value.replaceAll("'", "''")}'`;
}
function tables(plan) {
  return plan
    .filter(
      ({ op }) =>
        op.endsWith('-create') ||
        ['text', 'array', 'integer', 'ReadFile', 'ReadFileLines'].includes(op)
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
  function slot(prefix, key) {
    if (prefix) {
      return binding(prefix);
    }
    if (key === 'n' || key === 'm') {
      return signed();
    }
    if (key === 'a') {
      return arraySlot();
    }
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
function lift({ op, c, k, n, m, v, w, x, y, a, j }) {
  if (op === 'ReadFile') {
    return [
      declare(c, 'text', node(op, { arguments: [k] })),
      node('Evaluate', {
        expression: node('WriteFile', { arguments: [j, name(c)] }),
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
  if (op === 'text' || op === 'integer') {
    return [declare(c, op, k ?? n)];
  }
  if (op === 'Length') {
    return [print(node('Length', { array: v }))];
  }
  if (v) {
    return [print(node(op, { arguments: [v, w, n, m].filter(Boolean) }))];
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
    p.skipSeparators();
  }
  const plan = actions(statements);
  if (!plan) {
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
