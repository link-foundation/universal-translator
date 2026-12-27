// Lower closed text calls to the ordinary checked SQLite vector operations.
// A character's rank preserves scalar order. Rank zero represents the empty
// result of reading at the end of a string, including an empty input.
import { block, name, node, number, rewrite, text, walk } from './tree.js';
import { sqliteWritesUnescaped } from './sql-values.js';

function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported SQLite text input');
  }
  return ok;
}
const bin = (operator, left, right) =>
  node('Binary', { operator, left, right });
const at = (key, index) => node('Index', { array: name(key), index });
const loop = (variable, start, end, items) =>
  node('CountingLoop', { variable, start, end, body: block(items) });
const declare = (key, type, value) =>
  node('Declaration', { name: key, type, value, mutable: false });
const vector = (key, elements, type = 'array') =>
  declare(key, type, node('ArrayLiteral', { elements }));
const format = (parts) => node('Interpolation', { parts, type: 'text' });
const cursor = 'utinputrow';
const alphabet = 'utinputchars';

function argumentsOf(item, fn) {
  const call = item.value;
  check(
    item.kind === 'Print' &&
      item.newline &&
      call?.kind === 'Call' &&
      call.callee === fn.name &&
      call.arguments.length === fn.parameters.length
  );
  return call.arguments.map((arg) => {
    check(
      arg.kind === 'Text' &&
        arg.value.length <= 128 &&
        sqliteWritesUnescaped(arg.value)
    );
    return arg.value;
  });
}

function inspect(fn) {
  const names = new Set(fn.parameters.map((p) => p.name));
  check(names.size === fn.parameters.length);
  const letters = new Set();
  const inputs = new Set();
  const constants = new Set();
  const plain = new Set();
  const parameters = new Set(names);
  let count = 0;
  walk(fn.body, (v) => {
    check(++count <= 256 && !['Call', 'LoopControl'].includes(v.kind));
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      const key = v.name ?? v.variable;
      check(!names.has(key));
      names.add(key);
      if (v.kind === 'Declaration' && v.value.kind === 'TextItem') {
        check(!v.mutable);
        letters.add(key);
      }
    }
    if (v.kind === 'Assignment') {
      check(!parameters.has(v.name) && !letters.has(v.name));
    }
    if (['TextItem', 'TextLength', 'TextSlice'].includes(v.kind)) {
      const [source] = v.arguments;
      if (source.kind === 'Text') {
        check(
          source.value.length <= 128 && sqliteWritesUnescaped(source.value)
        );
        constants.add(source.value);
      } else {
        check(source.kind === 'Name' && parameters.has(source.name));
        inputs.add(source.name);
      }
    } else if (v.kind === 'Name' && parameters.has(v.name)) {
      plain.add(v.name);
    }
  });
  for (const key of names) {
    check(!key.startsWith('utinput'));
  }
  for (const key of inputs) {
    plain.delete(key);
  }
  return { letters, inputs, constants, plain };
}

// Each invocation gets an independent vector. An out-of-range index cannot
// spill into the next call's text, even when both share a backing table.
function tables(fn, rows, info) {
  const outer = [];
  const inner = [];
  const refs = new Map();
  const literals = new Map();
  const characters = new Set();
  const columns = fn.parameters.map((p, i) => {
    const values = rows.map((row) => row[i]);
    if (info.inputs.has(p.name)) {
      for (const value of values) {
        for (const ch of value) {
          characters.add(ch);
        }
      }
    }
    return values;
  });
  for (const value of info.constants) {
    for (const ch of value) {
      characters.add(ch);
    }
  }
  const chars = [
    '',
    ...[...characters].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)),
  ];
  check(chars.length <= 64);
  const codes = (s) => [...s].map((ch) => number(chars.indexOf(ch)));
  for (const [i, p] of fn.parameters.entries()) {
    const key = `utinput${i}`;
    const values = columns[i];
    if (!info.inputs.has(p.name)) {
      check(info.plain.has(p.name));
      outer.push(vector(key, values.map(text), 'array<text>'));
      refs.set(p.name, at(key, name(cursor)));
      continue;
    }
    const data = values.flatMap(codes);
    const starts = [0];
    for (const value of values) {
      starts.push(starts.at(-1) + [...value].length);
    }
    check(data.length <= 64);
    const pos = `${key}pos`;
    const off = `${key}off`;
    const size = `${key}size`;
    const j = `${key}j`;
    const slot = `${key}slot`;
    outer.push(vector(key, data), vector(pos, starts.map(number)));
    inner.push(
      declare(off, 'integer', at(pos, name(cursor))),
      declare(
        size,
        'integer',
        bin('subtract', at(pos, bin('add', name(cursor), number(1))), name(off))
      ),
      {
        ...declare(
          slot,
          'array',
          node('NewArray', {
            length: bin('add', name(size), number(1)),
            fill: number(0),
          })
        ),
        elementsAssigned: true,
      },
      loop(j, number(0), name(size), [
        node('IndexAssignment', {
          name: slot,
          index: name(j),
          value: at(key, bin('add', name(off), name(j))),
        }),
      ])
    );
    refs.set(p.name, { slot, size: name(size) });
  }
  for (const s of info.constants) {
    const slot = `utinputliteral${literals.size}`;
    const data = codes(s);
    check(data.length < 64);
    outer.push(vector(slot, [...data, number(0)]));
    literals.set(s, { slot, size: number(data.length) });
  }
  return { outer, inner, refs, literals, chars };
}

function compare(v, letter) {
  check(
    v.right.kind === 'Number' &&
      v.right.value === 0 &&
      [
        'equal',
        'notEqual',
        'less',
        'lessOrEqual',
        'greater',
        'greaterOrEqual',
      ].includes(v.operator)
  );
  const [left, right] = v.left.arguments.map(letter);
  return bin(v.operator, left, right);
}

function specialize(fn, rows) {
  const info = inspect(fn);
  const { outer, inner, refs, literals, chars } = tables(fn, rows, info);
  let lookup = false;
  function letter(value) {
    if (value.kind === 'Text' && [...value.value].length <= 1) {
      const rank = chars.indexOf(value.value);
      check(rank !== -1);
      return number(rank);
    }
    check(value.kind === 'ScalarRank');
    return value.value;
  }
  function project(value) {
    if (value.kind !== 'ScalarRank') {
      return value;
    }
    lookup = true;
    return at(alphabet, value.value);
  }
  const source = (v) =>
    check(v.kind === 'Text' ? literals.get(v.value) : refs.get(v.name));
  const items = rewrite(fn.body.statements, (v) => {
    if (v.kind === 'Name' && info.letters.has(v.name)) {
      return node('ScalarRank', { value: name(v.name) });
    }
    if (v.kind === 'Name' && info.plain.has(v.name)) {
      return refs.get(v.name);
    }
    if (v.kind === 'TextLength') {
      return source(v.arguments[0]).size;
    }
    if (v.kind === 'TextItem') {
      return node('ScalarRank', {
        value: at(source(v.arguments[0]).slot, v.arguments[1]),
      });
    }
    if (v.kind === 'Binary' && v.left.kind === 'TextCompare') {
      return compare(v, letter);
    }
    if (v.kind === 'Declaration' && info.letters.has(v.name)) {
      return { ...v, type: 'integer', value: letter(v.value) };
    }
    if (
      v.kind === 'Declaration' &&
      v.type === 'text' &&
      v.value.kind === 'Index'
    ) {
      return { ...v, value: format([v.value]) };
    }
    if (v.kind === 'Interpolation') {
      return format(v.parts.map(project));
    }
    return v;
  });
  const last = items.pop();
  check(last?.kind === 'Return' && last.value);
  inner.push(...items);
  let value = project(last.value);
  if (value.kind === 'TextSlice') {
    const [v, start, end] = value.arguments;
    const key = 'utinputout',
      i = 'utinputi';
    lookup = true;
    inner.push(
      { ...declare(key, 'text', text('')), mutable: true },
      loop(i, start, end, [
        node('Assignment', {
          name: key,
          operator: '=',
          value: format([name(key), at(alphabet, at(source(v).slot, name(i)))]),
        }),
      ])
    );
    value = name(key);
  }
  inner.push(node('Print', { value, newline: true }));
  walk(inner, (v) =>
    check(
      !['ScalarRank', 'TextCompare', 'TextSlice', 'Return'].includes(v.kind) &&
        !(v.kind === 'Name' && info.inputs.has(v.name))
    )
  );
  if (lookup) {
    outer.push(vector(alphabet, chars.map(text), 'array<text>'));
  }
  return [...outer, loop(cursor, number(0), number(rows.length), inner)];
}

function textFunction(fn, fields) {
  return (
    fn.kind === 'Function' &&
    ['text', 'integer'].includes(fn.returnType) &&
    fn.body?.statements &&
    fn.parameters?.length &&
    fn.parameters.length <= 4 &&
    !fn.comments?.length &&
    fn.parameters.every((p) => p.type === 'text') &&
    Object.keys(fn).every((key) => fields.has(key))
  );
}

export function specializeTextInputs(program, fields) {
  if (program.functions.length !== 1 || program.mainParameters?.length) {
    return;
  }
  const [fn] = program.functions;
  if (!textFunction(fn, fields)) {
    return;
  }
  try {
    const calls = program.main.statements.filter(
      (s) => !['Blank', 'Comment'].includes(s.kind)
    );
    check(calls.length && calls.length <= 63);
    const statements = specialize(
      fn,
      calls.map((s) => argumentsOf(s, fn))
    );
    return { ...program, functions: [], main: { ...program.main, statements } };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
}
