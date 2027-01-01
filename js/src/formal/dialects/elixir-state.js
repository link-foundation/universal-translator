import { currentLoopControl } from '../../meta/loop-control.js';
import { rewrite } from '../../meta/tree.js';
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
      ['Assignment', 'IndexAssignment', 'ArrayAppend'].includes(s.kind)
    ) {
      const name = s.kind === 'ArrayAppend' ? s.array.name : s.name;
      if (!locals.has(name)) {
        names.add(name);
      }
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

function sequenceEnd(tokens, same, j, fail) {
  let k = j + 4;
  const range = same(k, ['(']);
  if (range) {
    let depth = 1;
    while (depth && ++k < tokens.length) {
      if (same(k, ['('])) {
        depth++;
      }
      if (same(k, [')'])) {
        depth--;
      }
    }
    k++;
  } else {
    const stream = ['Stream', '.', 'cycle', '(', '[', 'nil', ']', ')'];
    if (!same(k, stream)) {
      fail();
    }
    k += stream.length;
  }
  return { k, range };
}
function reductionHeader(tokens, out, same, j, tuple, fail) {
  const { k, range } = sequenceEnd(tokens, same, j, fail);
  const variable = tokens[k + tuple.length + 3];
  const arg = range ? variable?.value : '_';
  const args = [',', ...tuple, ',', 'fn', arg, ',', ...tuple, '->', '\n'];
  if (variable?.type !== 'name' || !same(k, args)) {
    fail();
  }
  const start = k + args.length;
  const control = same(start, ['try', 'do', '\n']);
  const i = start + (control ? 3 : 0);
  if (range) {
    if (!control) {
      fail();
    }
    out.push(
      { ...tokens[j + 1], value: 'for' },
      variable,
      { ...tokens[j], value: '<-' },
      ...tokens.slice(j + 5, k - 1),
      tokens[start + 1],
      tokens[start + 2]
    );
  } else {
    if (!same(i, ['if'])) {
      fail();
    }
    out.push({ ...tokens[i], value: 'while' });
  }
  return {
    state: { tuple, loop: true, range, control },
    index: range ? i - 1 : i,
  };
}
function reductionEnd(state) {
  const end = ['{', ':', 'cont', ',', ...state.tuple, '}', '\n'];
  if (!state.range) {
    end.push(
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
      '\n'
    );
  }
  if (state.control) {
    end.push(
      'catch',
      '\n',
      '{',
      ':',
      'ut_loop',
      ',',
      'result',
      '}',
      '->',
      'result',
      '\n',
      'end',
      '\n'
    );
  }
  return [...end, 'end'];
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
  function transfer(i, fail) {
    const loop = stack.findLast((frame) => frame.loop);
    const tag = tokens[i + 8]?.value;
    if (
      !loop?.control ||
      !['halt', 'cont'].includes(tag) ||
      !same(i + 8, [tag, ',', ...loop.tuple, '}', '}', ')', '\n'])
    ) {
      fail();
    }
    out.push({
      ...tokens[i],
      value: tag === 'halt' ? ':ut_break' : ':ut_continue',
    });
    return i + 12 + loop.tuple.length;
  }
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
    const fail = () => {
      throw new SyntaxError('Invalid Elixir state tuple', t.line);
    };
    if (same(i, ['throw', '(', '{', ':', 'ut_loop', ',', '{', ':'])) {
      i = transfer(i, fail);
      continue;
    }
    if (!same(i, ['{'])) {
      out.push(t);
      continue;
    }
    const state = stack.at(-1);
    if (state?.loop && same(i, ['{', ':', 'cont', ','])) {
      const end = reductionEnd(state);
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
    if (same(j, ['=', 'Enum', '.', 'reduce_while'])) {
      const header = reductionHeader(tokens, out, same, j, tuple, fail);
      stack.push(header.state);
      i = header.index;
      continue;
    }
    i = branchEnd(state, tuple, i, j, fail);
  }
  if (stack.length) {
    throw new SyntaxError('Incomplete Elixir state tuple', tokens.at(-1).line);
  }
  return out;
}

function returnScopeStart(tokens, at) {
  const i = tokens.findIndex((t) => !['comment', 'newline'].includes(t.type));
  return i >= 0 && at(i, 'try', 'do', '\n') ? i : -1;
}

// A tagged throw exits an anonymous reducer as well as ordinary branches.
// Accept the exact matching handler in a function or around a fragment.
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
  let fragment = false;
  const fragmentStart = returnScopeStart(tokens, at);
  function handlerEnd(i) {
    if (!fragment) {
      return i + 10;
    }
    if (
      tokens
        .slice(i + 12)
        .some((token) => !['newline', 'end'].includes(token.type))
    ) {
      fail(tokens[i]);
    }
    fragment = false;
    return i + 11;
  }
  const close = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i === fragmentStart) {
      method = true;
      fragment = true;
      i += 2;
      continue;
    }
    if (at(i, 'def')) {
      if (pending || fragment) {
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
      i = handlerEnd(i);
      pending = false;
      method = false;
    } else {
      out.push(t);
    }
  }
  if (pending || fragment) {
    fail(tokens.at(-1));
  }
  return out;
}

// Catch a tagged transfer inside the nearest reducer, preserving updates
// made before the transfer. Function returns use a distinct tag.
export function controlledLoop(e, s, items) {
  if (
    !currentLoopControl(s.body, 'break') &&
    !currentLoopControl(s.body, 'continue')
  ) {
    return false;
  }
  const tuple = stateTuple(s);
  const seq = items === undefined ? 'Stream.cycle([nil])' : `(${items})`;
  e.openBlock(
    `${tuple} = Enum.reduce_while ${seq}, ${tuple}, fn ${s.variable ?? '_'}, ${tuple} ->`
  );
  e.openBlock('try do');
  if (items === undefined) {
    e.openBlock(`if ${e.condition(s.condition)} do`);
  }
  e.body(
    rewrite(s.body, (item) =>
      item.kind === 'LoopControl' ? { ...item, loopState: tuple } : item
    )
  );
  e.line(`{:cont, ${tuple}}`);
  if (items === undefined) {
    e.depth--;
    e.line('else');
    e.depth++;
    e.line(`{:halt, ${tuple}}`);
    e.closeBlock();
  }
  e.depth--;
  e.line('catch');
  e.depth++;
  e.line('{:ut_loop, result} -> result');
  e.closeBlock();
  e.closeBlock();
  return true;
}

export function comprehension(e, s) {
  const tuple = stateTuple(s);
  const items =
    s.kind === 'ForEach'
      ? e.expression(s.array)
      : `${e.expression(s.start)}..(${e.expression(s.end, 5)} - 1)//1`;
  if (controlledLoop(e, s, items)) {
    return;
  }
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
