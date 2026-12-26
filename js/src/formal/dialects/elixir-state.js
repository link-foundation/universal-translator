import { SyntaxError } from '../lexer.js';

// Elixir returns rebound names explicitly from both arms and carries them
// as the accumulator of a finite reduction over an infinite stream.
export function stateTuple(node) {
  const names = new Set();
  function visit(s, locals) {
    if (!s) {
      return;
    }
    if (s.kind === 'Block') {
      const scope = new Set(locals);
      for (const item of s.statements) {
        visit(item, scope);
      }
    } else if (s.kind === 'Declaration') {
      locals.add(s.name);
    } else if (
      ['Assignment', 'IndexAssignment'].includes(s.kind) &&
      !locals.has(s.name)
    ) {
      names.add(s.name);
    } else if (s.kind === 'If') {
      visit(s.then, locals);
      visit(s.otherwise, locals);
    } else if (['While', 'CountingLoop', 'ForEach'].includes(s.kind)) {
      visit(s.body, locals);
    }
  }
  visit(node, new Set());
  return `{${[...names].join(', ')}}`;
}

function comprehensionEnd(tokens, out, same, j, tuple, fail) {
  let k = j + 2;
  while (
    k < tokens.length &&
    tokens[k].type !== 'newline' &&
    !same(k, [',', 'reduce', ':'])
  ) {
    k++;
  }
  const header = [
    ',',
    'reduce',
    ':',
    ...tuple,
    'do',
    '\n',
    ...tuple,
    '->',
    '\n',
  ];
  if (!same(k, header)) {
    fail();
  }

  out.push(
    ...tokens.slice(j + 1, k),
    tokens[k + 3 + tuple.length],
    tokens[k + 4 + tuple.length]
  );
  return k + header.length - 1;
}

// Restrict lowering to the complete tuple protocol. A different accumulator
// or a changed termination branch must never acquire ordinary while semantics.
export function lowerState(source) {
  const tokens = listOperations(source);
  const out = [];
  const stack = [];
  const same = (i, words) =>
    words.every(
      (v, j) =>
        tokens[i + j]?.value === v &&
        ['name', 'symbol', 'newline'].includes(tokens[i + j].type)
    );
  function readTuple(i, fail) {
    const tuple = ['{'];
    let j = i + 1;
    while (!same(j, ['}'])) {
      if (j !== i + 1) {
        if (!same(j, [','])) {
          fail();
        }
        tuple.push(',');
        j++;
      }
      if (tokens[j]?.type !== 'name' || tuple.includes(tokens[j].value)) {
        fail();
      }
      tuple.push(tokens[j++].value);
    }
    tuple.push('}');
    j++;
    return { tuple, j };
  }
  function branchEnd(state, tuple, i, j, fail) {
    if (
      !state ||
      state.loop ||
      !same(i, state.tuple) ||
      tuple.length !== state.tuple.length
    ) {
      fail();
    }
    if (!state.otherwise && same(j, ['\n', 'else', '\n'])) {
      state.otherwise = true;
      if (same(j + 3, [...tuple, '\n', 'end'])) {
        stack.pop();
        i = j + tuple.length + 3;
      } else {
        i = j;
      }
    } else if (state.otherwise && same(j, ['\n', 'end'])) {
      stack.pop();
      i = j;
    } else {
      fail();
    }
    return i;
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!same(i, ['{'])) {
      out.push(t);
      continue;
    }
    const state = stack.at(-1);
    const fail = () => {
      throw new SyntaxError('Invalid Elixir state tuple', t.line);
    };
    if (state?.loop && same(i, ['{', ':', 'cont', ','])) {
      const end = [
        '{',
        ':',
        'cont',
        ',',
        ...state.tuple,
        '}',
        '\n',
        'else',
        '\n',
        '{',
        ':',
        'halt',
        ',',
        ...state.tuple,
        '}',
        '\n',
        'end',
        '\n',
        'end',
      ];
      if (!same(i, end)) {
        fail();
      }
      stack.pop();
      out.push(tokens[i + end.length - 1]);
      i += end.length - 1;
      continue;
    }
    const { tuple, j } = readTuple(i, fail);
    if (same(j, ['=', 'for'])) {
      i = comprehensionEnd(tokens, out, same, j, tuple, fail);
      stack.push({ tuple, otherwise: true });
      continue;
    }
    if (same(j, ['=', 'if'])) {
      stack.push({ tuple });
      i = j;
      continue;
    }
    if (same(j, ['=', 'Enum'])) {
      const header = [
        '=',
        'Enum',
        '.',
        'reduce_while',
        'Stream',
        '.',
        'cycle',
        '(',
        '[',
        'nil',
        ']',
        ')',
        ',',
        ...tuple,
        ',',
        'fn',
        '_',
        ',',
        ...tuple,
        '->',
        '\n',
        'if',
      ];
      if (!same(j, header)) {
        fail();
      }
      stack.push({ tuple, loop: true });
      i = j + header.length - 1;
      out.push({ ...tokens[i], value: 'while' });
      continue;
    }
    i = branchEnd(state, tuple, i, j, fail);
  }
  if (stack.length) {
    throw new SyntaxError('Incomplete Elixir state tuple', tokens.at(-1).line);
  }
  return out;
}

// A tagged throw exits an anonymous reducer as well as ordinary branches.
// Recognise it only inside a function with the matching catch clause.
export function earlyReturns(tokens, closing) {
  const out = [];
  const at = (i, ...values) =>
    values.every(
      (v, j) =>
        tokens[i + j]?.value === v &&
        ['name', 'symbol', 'newline'].includes(tokens[i + j].type)
    );
  const fail = (t) => {
    throw new SyntaxError('Unmatched Elixir function return', t.line);
  };
  let pending = false;
  let method = false;
  const close = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (at(i, 'def')) {
      if (pending) {
        fail(t);
      }
      method = true;
    }
    if (method && at(i, 'throw', '(', '{', ':', 'ut_return', ',')) {
      const j = closing(tokens, i + 1) + 1;
      if (!at(j - 2, '}', ')')) {
        fail(t);
      }
      close.add(j - 2);
      pending = true;
      out.push({ ...t, value: 'return' });
      i += at(i + 6, 'nil', '}', ')') ? 6 : 5;
    } else if (close.has(i)) {
      i++;
    } else if (
      pending &&
      at(
        i,
        'catch',
        '\n',
        '{',
        ':',
        'ut_return',
        ',',
        'value',
        '}',
        '->',
        'value',
        '\n',
        'end'
      )
    ) {
      i += 10;
      pending = false;
      method = false;
    } else {
      out.push(t);
    }
  }
  if (pending) {
    fail(tokens.at(-1));
  }
  return out;
}

export function comprehension(e, s) {
  const tuple = stateTuple(s);
  const items =
    s.kind === 'ForEach'
      ? e.expression(s.array)
      : `${e.expression(s.start)}..(${e.expression(s.end, 5)} - 1)//1`;
  const header = `for ${s.variable} <- ${items}`;
  if (tuple === '{}') {
    e.openBlock(`${header} do`);
    e.body(s.body);
  } else {
    e.openBlock(`${tuple} = ${header}, reduce: ${tuple} do`);
    e.openBlock(`${tuple} ->`);
    e.body(s.body);
    e.line(tuple);
    e.depth--;
  }
  e.closeBlock();
}

// Normalize only list updates that rebind the same list. A replacement
// assigned to a different name creates a second value, not an indexed store.
function listOperations(tokens) {
  const out = [];
  const close = new Map();
  function delimiter(start, value) {
    let depth = 0;
    for (let i = start; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type !== 'symbol') {
        continue;
      }
      if (depth === 0 && t.value === value) {
        return i;
      }
      if (['(', '[', '{'].includes(t.value)) {
        depth++;
      }
      if ([')', ']', '}'].includes(t.value)) {
        depth--;
      }
      if (depth < 0) {
        break;
      }
    }
    throw new SyntaxError(
      'Invalid Elixir list operation',
      tokens[start - 1].line
    );
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const match = (...words) =>
      words.every(
        (word, k) =>
          tokens[i + k]?.value === word &&
          ['symbol', 'name'].includes(tokens[i + k].type)
      );
    const symbol = (value) => ({ ...t, type: 'symbol', value });
    if (close.has(i)) {
      out.push(...close.get(i));
    } else if (
      t.type === 'name' &&
      match(t.value, '=', 'List', '.', 'replace_at', '(', t.value, ',')
    ) {
      const comma = delimiter(i + 8, ',');
      const end = delimiter(comma + 1, ')');
      close.set(comma, [symbol(']'), symbol('=')]);
      close.set(end, []);
      out.push(t, symbol('['));
      i += 7;
    } else if (
      tokens[i + 4]?.type === 'name' &&
      match('Enum', '.', 'fetch!', '(', tokens[i + 4].value, ',')
    ) {
      close.set(delimiter(i + 6, ')'), [symbol(']')]);
      out.push(tokens[i + 4], symbol('['));
      i += 5;
    } else {
      out.push(t);
    }
  }
  return out;
}
