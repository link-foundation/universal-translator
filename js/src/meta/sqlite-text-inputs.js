// Lower closed text calls to the ordinary checked SQLite vector operations.
// A character's rank preserves scalar order. Rank zero represents the empty
// result of reading at the end of a string, including an empty input.
import { block, name, node, number, rewrite, text, walk } from './tree.js';
import { appendHelper, substitute } from './sqlite-array-inputs.js';
import { expandRadixParser } from './sqlite-radix.js';
import {
  dictionarySlices,
  selectWord,
  wordTraversal,
} from './sqlite-word-inputs.js';
import { scalarPairs, scalarSearch } from './sqlite-scalar-lookup.js';
import { floorTerm } from './sqlite-helper.js';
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
const done = 'utinputdone';
const assign = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const branch = (condition, yes, no) =>
  node('If', {
    condition,
    then: block(yes),
    ...(no && { otherwise: block(no) }),
  });
const jump = (depth) =>
  node('LoopControl', { action: depth ? 'break' : 'continue' });

function printedCall(item, fn) {
  if (fn.returnType === 'boolean') {
    check(item.kind === 'If');
    for (const [arm, expected] of [
      [item.then, 1],
      [item.otherwise, 0],
    ]) {
      const [print] = arm?.statements ?? [];
      check(
        arm?.statements?.length === 1 &&
          print.kind === 'Print' &&
          print.newline &&
          print.value.kind === 'Number' &&
          print.value.value === expected
      );
    }
    item = { kind: 'Print', newline: true, value: item.condition };
  }
  return item;
}

function argumentsOf(input, fn) {
  const item = printedCall(input, fn);
  const call = item.value;
  check(
    item.kind === 'Print' &&
      item.newline &&
      call?.kind === 'Call' &&
      call.callee === fn.name &&
      call.arguments.length === fn.parameters.length
  );
  return call.arguments.map((arg, i) => {
    if (fn.parameters[i].type === 'array<text>') {
      check(arg.kind === 'ArrayLiteral' && arg.elements.length <= 63);
      return arg.elements.map((word) => {
        check(
          word.kind === 'Text' &&
            word.value.length <= 512 &&
            sqliteWritesUnescaped(word.value)
        );
        return word.value;
      });
    }
    if (fn.parameters[i].type === 'integer') {
      check(
        arg.kind === 'Number' &&
          arg.type === 'integer' &&
          Number.isSafeInteger(arg.value) &&
          !Object.is(arg.value, -0)
      );
      return arg;
    }
    check(
      arg.kind === 'Text' &&
        arg.value.length <= 512 &&
        sqliteWritesUnescaped(arg.value)
    );
    return arg.value;
  });
}

// An empty-initialized variable can hold rank zero if every subsequent
// write is a scalar. Iterate so that a selection can feed another one
// regardless of the order in which their declarations appear.
function optionalLetters(body, letters) {
  const writes = new Map();
  walk(body, (v) => {
    if (
      v.kind === 'Declaration' &&
      v.mutable &&
      v.value.kind === 'Text' &&
      v.value.value === ''
    ) {
      writes.set(v.name, []);
    }
    if (v.kind === 'Assignment') {
      writes.get(v.name)?.push(v.value);
    }
  });
  const scalar = (v) =>
    v.kind === 'TextItem' || (v.kind === 'Name' && letters.has(v.name));
  let changed;
  do {
    changed = false;
    for (const [id, values] of writes) {
      if (values.length && values.every(scalar)) {
        letters.add(id);
        writes.delete(id);
        changed = true;
      }
    }
  } while (changed);
}

function inspect(fn) {
  const names = new Set(fn.parameters.map((p) => p.name));
  check(names.size === fn.parameters.length);
  const aliases = new Map();
  const accumulators = new Set();
  const emptiness = new Set();
  const lengths = new Map();
  const indexed = new Set();
  walk(fn.body, (item) => {
    if (item.kind === 'Declaration' && item.value.kind === 'Text') {
      if (item.mutable) {
        accumulators.add(item.name);
      } else {
        aliases.set(item.name, item.value);
      }
    }
  });
  const letters = new Set();
  const inputs = new Set();
  const constants = new Set();
  const plain = new Set();
  const compared = new Set();
  const comparisons = new Set();
  const parameters = new Set(names);
  let lookup;
  function inspectOperands([left, right]) {
    if (left.kind === 'TextSlice' && right.kind === 'Text') {
      check(right.value.length <= 128 && sqliteWritesUnescaped(right.value));
      constants.add(right.value);
    }
    if (
      accumulators.has(left.name) &&
      right.kind === 'Text' &&
      right.value === ''
    ) {
      emptiness.add(left.name);
    }
  }
  function inspectComparison(v) {
    if (v.kind === 'ScalarLookup') {
      lookup = v;
    }
    if (
      v.kind === 'Assignment' &&
      letters.has(v.name) &&
      v.value.kind === 'Text' &&
      [...v.value.value].length === 1 &&
      sqliteWritesUnescaped(v.value.value)
    ) {
      comparisons.add(v.value.value);
    }
    if (v.kind === 'TextCompare') {
      inspectOperands(v.arguments);
      for (const arg of v.arguments) {
        if (
          arg.kind === 'Text' &&
          [...arg.value].length === 1 &&
          sqliteWritesUnescaped(arg.value)
        ) {
          comparisons.add(arg.value);
        }
        if (arg.kind === 'Name' && parameters.has(arg.name)) {
          compared.add(arg.name);
        }
      }
    }
  }
  function inspectTextSource(v) {
    if (['TextItem', 'TextLength', 'TextSlice'].includes(v.kind)) {
      const input = v.arguments[0];
      const source =
        input.kind === 'Name' ? (aliases.get(input.name) ?? input) : input;
      if (source.kind === 'Name' && accumulators.has(source.name)) {
        if (v.kind !== 'TextLength') {
          indexed.add(source.name);
        }
        if (!lengths.has(source.name)) {
          lengths.set(source.name, `utinputlength${lengths.size}`);
        }
      } else if (source.kind === 'Text') {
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
  }
  let count = 0;
  walk(fn.body, (v) => {
    check(++count <= 256 && v.kind !== 'Call');
    if (v.kind === 'Print') {
      check(fn.returnType === 'integer' && v.newline);
    }
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      const key = v.name ?? v.variable;
      check(!names.has(key));
      names.add(key);
      if (
        v.kind === 'Declaration' &&
        (v.value.kind === 'TextItem' ||
          (v.value.kind === 'Name' && letters.has(v.value.name)))
      ) {
        letters.add(key);
      }
    }
    if (v.kind === 'Assignment') {
      check(!parameters.has(v.name) && !aliases.has(v.name));
    }
    inspectComparison(v);
    inspectTextSource(v);
  });
  optionalLetters(fn.body, letters);
  for (const key of [...emptiness].sort()) {
    if (lengths.has(key) || letters.has(key)) {
      emptiness.delete(key);
    } else {
      lengths.set(key, `utinputlength${lengths.size}`);
    }
  }
  for (const key of names) {
    check(!key.startsWith('utinput'));
  }
  for (const key of inputs) {
    plain.delete(key);
  }
  return {
    aliases,
    lookup,
    sizes: 0,
    indexed,
    emptiness,
    lengths,
    letters,
    inputs,
    constants,
    plain,
    compared,
    comparisons,
  };
}

// Each invocation gets an independent vector. An out-of-range index cannot
// spill into the next call's text, even when both share a backing table.
function packedRead(outer, key, data, { slot, j }, index, unpack = (v) => v) {
  const copy = (value) =>
    node('IndexAssignment', {
      name: slot,
      index: name(j),
      value: unpack(value),
    });
  let read = copy(at(key, index));
  for (let start = 64; start < data.length; start += 64) {
    const tail = `${key}tail${start}`;
    outer.push(vector(tail, data.slice(start, start + 64)));
    read = branch(
      bin('less', index, number(start)),
      [read],
      [copy(at(tail, bin('subtract', index, number(start))))]
    );
  }
  return read;
}

// Long columns otherwise carry one cell per character on every recursive
// row. Ranks are in 0..99, so four base-100 digits fit in a signed i32.
// Keep offsets in scalars, even when two calls share the same packed cell.
function inputRead(outer, key, data, target, index, positions) {
  if (data.length <= 64) {
    outer.push(vector(key, data), positions);
    return packedRead(outer, key, data, target, index);
  }
  const packed = [];
  for (let i = 0; i < data.length; i += 4) {
    packed.push(
      number(
        data.slice(i, i + 4).reduceRight((v, rank) => v * 100 + rank.value, 0)
      )
    );
  }
  const powers = `${key}powers`;
  outer.push(
    vector(key, packed.slice(0, 64)),
    positions,
    vector(powers, [1, 100, 10000, 1000000].map(number))
  );
  const divisor = at(powers, bin('remainder', index, number(4)));
  const unpack = (cell) =>
    bin('remainder', bin('divide', cell, divisor), number(100));
  return packedRead(
    outer,
    key,
    packed,
    target,
    bin('divide', index, number(4)),
    unpack
  );
}

function scalarBuffer({ outer, inner, words, codes }, key, i, values) {
  let position = name(cursor);
  let setup = inner;
  if (i === words?.index) {
    outer.push(
      vector('utinputcounts', words.lengths),
      vector('utinputstarts', words.offsets)
    );
  }
  if (words?.variables.has(i)) {
    setup = [];
    words.setup.set(words.variables.get(i), setup);
    position = bin(
      'add',
      at('utinputstarts', name(cursor)),
      name(words.variables.get(i))
    );
  }
  // A constant text parameter is immutable throughout this batch. Keep
  // its sentinel in the shared vector so reading at the end stays empty.
  if (
    !words?.variables.has(i) &&
    values.length > 1 &&
    values.every((v) => v === values[0])
  ) {
    const ranks = codes(values[0]);
    if (ranks.length < 100) {
      const size = `${key}size`;
      outer.push(
        vector(key, [...ranks, number(0)]),
        declare(size, 'integer', number(ranks.length))
      );
      return { slot: key, size };
    }
  }
  const data = values.flatMap(codes);
  const starts = [0];
  for (const value of values) {
    starts.push(starts.at(-1) + [...value].length);
  }
  // Keep each json_array call within the vector arity limit.
  check(data.length <= 1024);
  // All traversals read the same immutable word data. Each traversal
  // still owns its current offset, length, loop counter and buffer.
  const storage = words?.variables.has(i) ? `utinput${words.index}` : key;
  const pos = `${storage}pos`;
  const off = `${key}off`;
  const size = `${key}size`;
  const j = `${key}j`;
  const slot = `${key}slot`;
  const index = bin('add', name(off), name(j));
  const read = inputRead(
    storage === key ? outer : [],
    storage,
    data,
    { slot, j },
    index,
    vector(pos, starts.map(number))
  );
  setup.push(
    declare(off, 'integer', at(pos, position)),
    declare(
      size,
      'integer',
      bin('subtract', at(pos, bin('add', position, number(1))), name(off))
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
    loop(j, number(0), name(size), [read])
  );
  return { slot, size };
}

function tables(fn, rows, info, words) {
  const outer = [];
  const inner = [];
  const refs = new Map();
  const literals = new Map();
  const characters = new Set(info.comparisons);
  const columns = fn.parameters.map((p, i) => {
    const values = words?.variables.has(i)
      ? words.values
      : rows.map((row) => row[i]);
    if (info.inputs.has(p.name) || info.compared.has(p.name)) {
      check(p.type === 'text' || i === words?.index);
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
  check(chars.length <= 100);
  if (info.lookup) {
    const symbols = [...info.lookup.symbols];
    outer.push(
      vector(
        'utinputlookup',
        chars.map((ch) => {
          const index = symbols.indexOf(ch);
          return number(index === -1 ? info.lookup.missing : index);
        })
      )
    );
  }
  const codes = (s) => [...s].map((ch) => number(chars.indexOf(ch)));
  for (const [i, p] of fn.parameters.entries()) {
    const key = `utinput${i}`;
    const values = columns[i];
    if (!info.inputs.has(p.name)) {
      check(info.plain.has(p.name));
      const ref = at(key, name(cursor));
      if (p.type === 'integer') {
        outer.push(vector(key, values));
        inner.push(declare(p.name, 'integer', ref));
        refs.set(p.name, name(p.name));
      } else if (info.compared.has(p.name)) {
        const ranks = values.map((s) => {
          const rank = chars.indexOf(s);
          check(rank >= 0);
          return number(rank);
        });
        outer.push(vector(key, ranks));
        refs.set(p.name, node('ScalarRank', { value: ref }));
      } else {
        outer.push(vector(key, values.map(text), 'array<text>'));
        refs.set(p.name, ref);
      }
      continue;
    }
    const { slot, size } = scalarBuffer(
      { outer, inner, words, codes },
      key,
      i,
      values
    );
    refs.set(p.name, { slot, size: name(size) });
  }
  for (const s of info.constants) {
    const slot = `utinputliteral${literals.size}`;
    const data = codes(s);
    if (data.length < 100) {
      outer.push(vector(slot, [...data, number(0)]));
    } else {
      check(data.length < 1024);
      const key = `${slot}data`;
      const j = `${slot}j`;
      outer.push(vector(key, data.slice(0, 64)));
      const read = packedRead(outer, key, data, { slot, j }, name(j));
      outer.push(
        {
          ...declare(
            slot,
            'array',
            node('NewArray', {
              length: number(data.length + 1),
              fill: number(0),
            })
          ),
          elementsAssigned: true,
        },
        loop(j, number(0), number(data.length), [read])
      );
    }
    literals.set(s, { slot, size: number(data.length) });
  }
  // Mirror indexed accumulators with zero-filled rank vectors. The checked
  // flow must prove every read and write fits, including repeated letters.
  for (const key of info.indexed) {
    inner.push({
      ...declare(
        `${info.lengths.get(key)}slot`,
        'array',
        node('NewArray', {
          length: number(chars.length),
          fill: number(0),
        })
      ),
      elementsAssigned: true,
    });
  }
  return { outer, inner, refs, literals, chars };
}

function compare(v, letter, info) {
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
  const [value, blank] = v.left.arguments;
  const length = info.lengths.get(value.name);
  if (length && blank.kind === 'Text' && blank.value === '') {
    return bin(v.operator, name(length), number(0));
  }
  if (value.kind === 'TextSlice' || blank.kind === 'TextSlice') {
    check(['equal', 'notEqual'].includes(v.operator));
    return value.kind === 'TextSlice'
      ? v
      : { ...v, left: { ...v.left, arguments: [blank, value] } };
  }
  const [left, right] = v.left.arguments.map(letter);
  return bin(v.operator, left, right);
}

// Snapshot both endpoints before later statements can change the bounds.
// An empty or reversed span must never read a neighboring packed input.
function sliceRange(slice, source, statements, prefix) {
  const [input, start, end] = slice.arguments;
  const data = source(input);
  check(data.slot && !data.start);
  const lo = `${prefix}lo`;
  const hi = `${prefix}hi`;
  statements.push(
    { ...declare(lo, 'integer', start), mutable: true },
    branch(bin('less', name(lo), number(0)), [assign(lo, number(0))]),
    { ...declare(hi, 'integer', end), mutable: true },
    branch(bin('greater', name(hi), data.size), [assign(hi, data.size)]),
    branch(bin('less', name(hi), name(lo)), [assign(hi, name(lo))])
  );
  return {
    slot: data.slot,
    start: name(lo),
    end: name(hi),
    size: bin('subtract', name(hi), name(lo)),
  };
}

// Total integer predicates can stay together in one checked flow guard.
// Never evaluate an index, a call, or a variable divisor speculatively.
function totalGuard(test) {
  if (test.kind === 'Number' || test.kind === 'Name') {
    return true;
  }
  if (test.kind !== 'Binary') {
    return false;
  }
  if (test.operator === 'remainder') {
    return (
      test.right.kind === 'Number' &&
      test.right.value > 0 &&
      totalGuard(test.left)
    );
  }
  return (
    [
      'equal',
      'notEqual',
      'less',
      'lessOrEqual',
      'greater',
      'greaterOrEqual',
      'and',
      'or',
    ].includes(test.operator) &&
    totalGuard(test.left) &&
    totalGuard(test.right)
  );
}

function sliceCondition(info, source) {
  let comparisons = 0;
  return function condition(test, statements) {
    if (test.kind === 'Binary' && ['and', 'or'].includes(test.operator)) {
      if (totalGuard(test)) {
        return test;
      }
      // SQLite can evaluate both operands of a logical expression. Preserve
      // the source guard before lowering an indexed read or slice comparison.
      const left = condition(test.left, statements);
      const key = `utinputguard${comparisons++}`;
      const right = [];
      const value = condition(test.right, right);
      right.push(branch(value, [assign(key, number(1))]));
      const yes = [assign(key, number(1))];
      statements.push(
        { ...declare(key, 'integer', number(0)), mutable: true },
        test.operator === 'and' ? branch(left, right) : branch(left, yes, right)
      );
      return bin('equal', name(key), number(1));
    }
    if (test.kind !== 'Binary' || test.left.kind !== 'TextCompare') {
      return test;
    }
    const [slice, word] = test.left.arguments;
    check(
      slice.kind === 'TextSlice' &&
        (word.kind === 'Text' ||
          (word.kind === 'Name' && info.inputs.has(word.name)))
    );
    const other = source(word);
    const prefix = `utinputcmp${comparisons++}`;
    // Read an accumulator only for this comparison. Stored slices cannot
    // borrow the mutable slot across subsequent appends.
    const immediate = (value) => {
      if (!info.indexed.has(value.name)) {
        return source(value);
      }
      const length = info.lengths.get(value.name);
      return { slot: `${length}slot`, size: name(length) };
    };
    const data = sliceRange(slice, immediate, statements, prefix);
    const i = `${prefix}i`;
    const index = other.start ? bin('add', other.start, name(i)) : name(i);
    statements.push(
      { ...declare(prefix, 'integer', number(1)), mutable: true },
      branch(bin('equal', data.size, other.size), [
        assign(prefix, number(0)),
        loop(i, number(0), other.size, [
          branch(
            bin(
              'notEqual',
              at(data.slot, bin('add', data.start, name(i))),
              at(other.slot, index)
            ),
            [assign(prefix, number(1)), jump(1)]
          ),
        ]),
      ])
    );
    return bin(test.operator, name(prefix), number(0));
  };
}

function appendPart(item) {
  if (
    item.kind === 'Assignment' &&
    item.operator === '=' &&
    item.value.kind === 'Interpolation' &&
    item.value.parts.length === 2
  ) {
    const [first, part] = item.value.parts;
    if (first.kind === 'Name' && first.name === item.name) {
      return part;
    }
  }
}

function appendsSlice(item, info) {
  const part = appendPart(item);
  return (
    part?.kind === 'TextSlice' ||
    (part?.kind === 'Name' && info.inputs.has(part.name))
  );
}

// Rank zero appends the empty string. Update the counter after the
// assignment so an index depending on the old length still sees it.
function track(item, key, slot, presenceOnly = false) {
  if (item.kind === 'Declaration') {
    return {
      ...declare(key, 'integer', number([...item.value.value].length)),
      mutable: true,
    };
  }
  const part = check(appendPart(item));
  // An integer contributes at least one digit. Never use a presence
  // flag for a measured length or an indexed buffer.
  if (presenceOnly && part.type === 'integer') {
    return assign(key, number(1));
  }
  const increment = (n) => assign(key, bin('add', name(key), number(n)));
  if (!slot && part.kind === 'Text') {
    return increment([...part.value].length);
  }
  check(part.kind === 'Index' && part.array.name === alphabet);
  const update = [increment(1)];
  if (slot) {
    update.unshift(
      node('IndexAssignment', {
        name: slot,
        index: name(key),
        value: part.index,
      })
    );
  }
  return branch(bin('notEqual', part.index, number(0)), update);
}

function binding(v, info, refs) {
  if (v.type === 'boolean') {
    return bin('equal', name(v.name), number(1));
  }
  if (info.aliases.has(v.name)) {
    return info.aliases.get(v.name);
  }
  if (info.letters.has(v.name)) {
    return node('ScalarRank', { value: name(v.name) });
  }
  return info.plain.has(v.name) ? refs.get(v.name) : v;
}

function arithmetic(v) {
  if (
    v.kind === 'Unary' &&
    v.operator === 'not' &&
    v.operand.kind === 'Binary' &&
    v.operand.operator === 'equal'
  ) {
    return { ...v.operand, operator: 'notEqual' };
  }
  if (v.kind === 'Binary' && v.operator === 'floorDivide') {
    return floorTerm(v);
  }
  return v;
}

// Snapshot both the value and scalar count before advancing the word cursor.
function capturesInput(item, info) {
  return (
    item.kind === 'Assignment' &&
    item.operator === '=' &&
    item.value.kind === 'Name' &&
    info.inputs.has(item.value.name) &&
    info.lengths.has(item.name) &&
    !info.indexed.has(item.name)
  );
}

function scalarState(item, { info, letter, setups, output, source, refs }) {
  if (item.value.kind === 'TextSlice') {
    const statements = [];
    // A word cursor reuses its storage on the next pass.
    check(!item.mutable);
    if (setups.size) {
      const materialized = output(item.value);
      const part = materialized.pop().value;
      check(part?.kind === 'Name');
      materialized.push({ ...item, value: format([part]) });
      return materialized;
    }
    const view = sliceRange(
      item.value,
      source,
      statements,
      `utinputspan${refs.size}`
    );
    refs.set(item.name, view);
    info.inputs.add(item.name);
    return statements;
  }
  // A stored comparison exposes the sign, not the distance between ranks.
  const [left, right] = item.value.arguments.map(letter);
  const key = item.name;
  return [
    {
      ...declare(key, 'integer', bin('subtract', left, right)),
      mutable: true,
    },
    branch(bin('less', name(key), number(0)), [assign(key, number(-1))]),
    branch(bin('greater', name(key), number(0)), [assign(key, number(1))]),
  ];
}

// Boolean locals need a fresh value on every pass through the input loop.
function localState(item, { info, letter, setups, output, source, refs }) {
  if (item.kind === 'WordCursor') {
    return check(setups.get(item.variable));
  }
  check(item.kind !== 'Assignment' || !info.inputs.has(item.name));
  if (capturesInput(item, info)) {
    const result = output(item.value);
    const part = result.pop().value;
    result.push(
      assign(item.name, format([part])),
      assign(info.lengths.get(item.name), source(item.value).size)
    );
    return result;
  }
  if (
    item.kind === 'Declaration' &&
    ['TextCompare', 'TextSlice'].includes(item.value.kind)
  ) {
    return scalarState(item, { info, letter, setups, output, source, refs });
  }
  if (
    item.kind === 'Declaration' &&
    item.value.kind === 'NewArray' &&
    item.value.length.kind === 'Binary'
  ) {
    // Only a bound length selects SQLite's empty-safe allocation form.
    const key = `utinputsize${info.sizes++}`;
    return [
      declare(key, 'integer', item.value.length),
      {
        ...item,
        value: { ...item.value, length: name(key) },
      },
    ];
  }
  if (item.kind === 'Declaration' && item.type === 'boolean') {
    check(!item.mutable);
    return [
      { ...declare(item.name, 'integer', number(0)), mutable: true },
      branch(item.value, [assign(item.name, number(1))]),
    ];
  }
  const key = info.lengths.get(item.name);
  if (info.indexed.has(item.name)) {
    check(item.kind !== 'Declaration' || item.value.value === '');
    return [item, track(item, key, `${key}slot`)];
  }
  if (key && !appendsSlice(item, info)) {
    return [item, track(item, key, undefined, info.emptiness.has(item.name))];
  }
}

function readLetter(v, info, source) {
  const [input, index] = v.arguments;
  const slot = info.indexed.has(input.name)
    ? `${info.lengths.get(input.name)}slot`
    : source(input).slot;
  return node('ScalarRank', { value: at(slot, index) });
}

function writeLetter(v, letter) {
  // Keep a rank only when each write also represents one scalar.
  check(
    v.value.kind === 'ScalarRank' ||
      (v.value.kind === 'Text' &&
        ([...v.value.value].length === 1 ||
          (v.kind === 'Declaration' && v.value.value === '')))
  );
  if (v.kind === 'Assignment') {
    check(v.operator === '=');
    return { ...v, value: letter(v.value) };
  }
  return { ...v, type: 'integer', value: letter(v.value) };
}

function rewriteTerms(fn, info, refs, source, letter, project) {
  return rewrite(fn.body.statements, (v) => {
    if (v.kind === 'Name') {
      return binding(v, info, refs);
    }
    if (v.kind === 'TextLength') {
      const key = info.lengths.get(v.arguments[0].name);
      return key ? name(key) : source(v.arguments[0]).size;
    }
    if (v.kind === 'TextItem') {
      return readLetter(v, info, source);
    }
    if (v.kind === 'ScalarLookup') {
      return at('utinputlookup', letter(v.key));
    }
    if (v.kind === 'ScalarPair') {
      return bin(
        'add',
        bin('multiply', number(100), letter(v.parts[0])),
        letter(v.parts[1])
      );
    }
    if (v.kind === 'Binary' && v.left.kind === 'TextCompare') {
      return compare(v, letter, info);
    }
    if (
      ['Declaration', 'Assignment'].includes(v.kind) &&
      info.letters.has(v.name)
    ) {
      return writeLetter(v, letter);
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
    return arithmetic(v);
  });
}

// A counted loop over a whole text argument belongs to the repetition
// planner. Its structural and cumulative cost checks must remain decisive.
function wholeTextLoop(fn, info) {
  if (
    fn.returnType !== 'text' ||
    info.inputs.size ||
    info.compared.size ||
    fn.parameters.length !== 2 ||
    !fn.parameters.some((p) => p.type === 'text') ||
    !fn.parameters.some((p) => p.type === 'integer')
  ) {
    return false;
  }
  return fn.body.statements.some((item) => item.kind === 'CountingLoop');
}

function copySlice(value, counter, source, statements, suffix) {
  const [v, start, end] =
    value.kind === 'TextSlice'
      ? value.arguments
      : [
          value,
          source(value).start ?? number(0),
          source(value).end ?? source(value).size,
        ];

  const key = `utinputout${suffix}`,
    i = `utinputi${suffix}`;
  const append = assign(
    key,
    format([name(key), at(alphabet, at(source(v).slot, name(i)))])
  );
  const body = [append];
  let first = start;
  if (start.kind === 'Index') {
    const initial = `utinputfirst${suffix}`;
    statements.push(declare(initial, 'integer', start));
    first = name(initial);
  }
  let bound = end;
  if (counter) {
    // Snapshot the end before the loop changes the receiver's length.
    const limit = `utinputlimit${suffix}`;
    statements.push(declare(limit, 'integer', end));
    bound = name(limit);
    body.push(track(append, counter));
  }
  statements.push(
    { ...declare(key, 'text', text('')), mutable: true },
    loop(i, first, bound, body)
  );
  return name(key);
}

// Never redirect a jump into the synthetic loop over calls.
function checkJump(item, depth) {
  if (item.kind === 'LoopControl') {
    check(depth > 0 && item.action === 'break');
  }
}

// An array of slices of one immutable input only needs two integer vectors.
// Capture the clamped bounds at the write, before the scan cursor advances.
// A default pair (0, 0) denotes the initial empty string.
function sliceBuffer(fn) {
  const buffer = fn.body.statements.find(
    (s) =>
      s.kind === 'Declaration' &&
      s.type === 'array<text>' &&
      s.value.kind === 'NewArray' &&
      s.value.fill.kind === 'Text' &&
      s.value.fill.value === ''
  );
  if (!buffer) {
    return fn.body;
  }
  const key = buffer.name;
  const writes = [];
  walk(fn.body, (v) => {
    if (v.kind === 'IndexAssignment' && v.name === key) {
      writes.push(v);
    }
  });
  const [write] = writes;
  if (writes.length !== 1 || write.value.kind !== 'TextSlice') {
    return fn.body;
  }
  const input = write.value.arguments[0];
  check(
    input.kind === 'Name' &&
      fn.parameters.some((p) => p.name === input.name && p.type === 'text')
  );
  check(['Name', 'Number'].includes(write.index.kind));
  const bounds = ['utslicestarts', 'utsliceends'];
  const source = () => ({
    slot: input.name,
    size: node('TextLength', { arguments: [input], type: 'integer' }),
  });
  const body = rewrite(fn.body, (v) => {
    if (v.kind === 'Index' && v.array.kind === 'Name' && v.array.name === key) {
      check(['Name', 'Number'].includes(v.index.kind));
      return node('TextSlice', {
        arguments: [input, ...bounds.map((id) => at(id, v.index))],
        type: 'text',
      });
    }
    if (v.kind !== 'Block') {
      return v;
    }
    const statements = [];
    for (const item of v.statements) {
      if (item.kind === 'Declaration' && item.name === key) {
        for (const id of bounds) {
          statements.push({
            ...item,
            name: id,
            type: 'array',
            value: { ...item.value, type: 'array', fill: number(0) },
          });
        }
      } else if (item.kind === 'IndexAssignment' && item.name === key) {
        const range = sliceRange(
          item.value,
          source,
          statements,
          'utslicewrite'
        );
        for (const [i, value] of [range.start, range.end].entries()) {
          statements.push({ ...item, name: bounds[i], type: 'integer', value });
        }
      } else {
        statements.push(item);
      }
    }
    return { ...v, statements };
  });
  walk(body, (v) => check(v.name !== key));
  return body;
}

function specialize(fn, rows) {
  fn = selectWord(fn, rows, check);
  const words = wordTraversal(fn, rows, check, cursor);
  if (words) {
    fn = { ...fn, body: words.body, parameters: words.parameters };
  }
  const vectors = [];
  fn = { ...fn, body: scalarPairs(dictionarySlices(sliceBuffer(fn), vectors)) };
  const info = inspect(fn);
  if (words) {
    for (const i of words.variables.keys()) {
      check(info.inputs.has(fn.parameters[i].name));
    }
  }
  check(!wholeTextLoop(fn, info));
  const { outer, inner, refs, literals, chars } = tables(fn, rows, info, words);
  outer.push(...vectors);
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
  const items = rewriteTerms(fn, info, refs, source, letter, project);
  const last = items.pop();
  check(last?.kind === 'Return' && last.value);
  let slices = 0;
  function output(expr, counter) {
    const statements = [];
    if (fn.returnType === 'boolean') {
      const print = (n) => node('Print', { value: number(n), newline: true });
      return [branch(expr, [print(1)], [print(0)])];
    }
    // Decode only the spans used on this path. Interpolated arguments
    // need their own distinct buffers, just like a whole returned slice.
    function unpack(part) {
      const value = project(part);
      if (
        value.kind !== 'TextSlice' &&
        !(value.kind === 'Name' && info.inputs.has(value.name))
      ) {
        return value;
      }
      lookup = true;
      return copySlice(value, counter, source, statements, slices++ || '');
    }
    const value =
      expr.kind === 'Interpolation'
        ? format(expr.parts.map(unpack))
        : unpack(expr);
    statements.push(node('Print', { value, newline: true }));
    return statements;
  }
  // A return ends exactly one invocation. Unwind loops one at a time
  // before continuing the outer input loop, without evaluating the suffix.
  let exits = 0;

  const setups = words?.setup ?? new Map();
  const condition = sliceCondition(info, source);
  const context = { info, letter, setups, output, source, refs };
  function lower(body, depth) {
    const statements = [];
    for (const item of body) {
      checkJump(item, depth);
      const state = localState(item, context);
      if (state) {
        statements.push(...state);
      } else if (item.kind === 'Return') {
        statements.push(...output(item.value));
        if (depth) {
          exits++;
          statements.push(assign(done, number(1)));
        }
        statements.push(jump(depth));
      } else if (appendsSlice(item, info)) {
        check(fn.returnType !== 'boolean');
        const result = output(item.value.parts[1], info.lengths.get(item.name));
        const part = result.pop().value;
        statements.push(
          ...result,
          assign(item.name, format([name(item.name), part]))
        );
      } else if (item.kind === 'If') {
        const arm = item.otherwise;
        statements.push(
          branch(
            condition(item.condition, statements),
            lower(item.then.statements, depth),
            arm && lower(arm.kind === 'If' ? [arm] : arm.statements, depth)
          )
        );
      } else if (['While', 'CountingLoop'].includes(item.kind)) {
        const before = exits;
        const nested = lower(item.body.statements, depth + 1);
        const setup = setups.get(item.variable);
        if (setup) {
          nested.unshift(...setup);
        }
        const test = item.condition;
        if (test?.kind === 'Binary' && test.operator === 'and') {
          const guards = [];
          const right = condition(test.right, guards);
          guards.push(branch(right, nested, [jump(1)]));
          statements.push({
            ...item,
            condition: test.left,
            body: block(guards),
          });
        } else {
          statements.push({ ...item, body: block(nested) });
        }
        if (before !== exits) {
          statements.push(
            branch(bin('equal', name(done), number(1)), [jump(depth)])
          );
        }
      } else {
        statements.push(item);
      }
    }
    return statements;
  }
  const lowered = lower(items, 0);
  if (exits) {
    inner.push({ ...declare(done, 'integer', number(0)), mutable: true });
  }
  inner.push(...lowered, ...output(last.value));
  walk(inner, (v) =>
    check(
      !['ScalarRank', 'TextCompare', 'TextSlice', 'Return'].includes(v.kind) &&
        !(v.kind === 'Name' && info.inputs.has(v.name))
    )
  );
  if (lookup) {
    outer.push(vector(alphabet, chars.map(text), 'array<text>'));
  }
  const body = info.emptiness.size ? reuseInputSizes(inner, refs) : inner;
  return [...outer, loop(cursor, number(0), number(rows.length), body)];
}

// Immutable local copies of a packed input size within a pass would
// otherwise consume a recursive column and a transition per binding.
function reuseInputSizes(items, refs) {
  const sizes = new Set([...refs.values()].map((v) => v.size?.name));
  const aliases = new Map();
  walk(items, (v) => {
    if (
      v.kind === 'Declaration' &&
      !v.mutable &&
      v.value.kind === 'Name' &&
      sizes.has(v.value.name)
    ) {
      aliases.set(v.name, v.value);
    }
  });
  const keep = (v) => v.kind !== 'Declaration' || !aliases.has(v.name);
  return rewrite(items.filter(keep), (v) => {
    if (v.kind === 'Block') {
      return { ...v, statements: v.statements.filter(keep) };
    }
    return v.kind === 'Name' ? (aliases.get(v.name) ?? v) : v;
  });
}

// Leave straight-line integer calls to the ordinary helper planner.
// Text loops need per-call unwinding for returns and rank tables for indexing.
function needsTextLoop(fn) {
  if (
    fn.returnType !== 'text' &&
    !fn.parameters.some((p) => p.type === 'array<text>')
  ) {
    return false;
  }
  let needsLoop = false;
  walk(fn.body, (loopNode) => {
    if (['CountingLoop', 'While'].includes(loopNode.kind)) {
      walk(loopNode.body, (v) => {
        needsLoop ||= v.kind === 'Return' || v.kind === 'TextItem';
      });
    }
  });
  return needsLoop;
}

function singleList(fn, single) {
  return (
    single &&
    fn.parameters?.filter((p) => p.type === 'array<text>').length === 1
  );
}
function textFunction(fn, fields, single) {
  const list = singleList(fn, single);
  return (
    fn.kind === 'Function' &&
    ['text', 'integer', 'boolean'].includes(fn.returnType) &&
    fn.body?.statements &&
    fn.parameters?.length &&
    fn.parameters.length <= 8 &&
    (!fn.comments?.length || list) &&
    (fn.parameters.some((p) => p.type === 'text') || needsTextLoop(fn)) &&
    fn.parameters.every(
      (p) =>
        ['text', 'integer'].includes(p.type) ||
        (list && p.type === 'array<text>')
    ) &&
    Object.keys(fn).every((key) => fields.has(key))
  );
}

// Bind arguments at each append, including inside loops. A helper's return
// must never become a return from its caller.
function composeText(root, leaf) {
  let calls = 0;
  function expand(item) {
    const call = appendPart(item);
    if (call?.kind !== 'Call' || call.callee !== leaf.name) {
      return [item];
    }
    check(calls < 8);
    const items = check(
      appendHelper(item, new Map([[leaf.name, leaf]]), calls++)
    );
    walk(items, (v) => check(v.kind !== 'Return'));
    return items;
  }
  const body = rewrite(root.body, (v) =>
    v.kind === 'Block' ? block(v.statements.flatMap(expand)) : v
  );
  check(calls);
  return { ...root, body };
}

// Keep each helper's locals private. The expanded body still has to pass
// inspect's ordinary limits.
function compose(root, leaf) {
  check(root.name !== leaf.name);
  for (const body of [root.body, leaf.body]) {
    let count = 0;
    walk(body, () => check(++count <= 256));
  }
  walk(root.body, (v) => {
    check(!(v.name ?? v.variable)?.startsWith('utleaf'));
  });
  check(root.parameters.every((p) => !p.name.startsWith('utleaf')));
  if (leaf.returnType === 'text') {
    return composeText(root, leaf);
  }
  const search = scalarSearch(root, leaf, check);
  if (search) {
    return search;
  }
  const [first, ...rest] = root.body.statements;
  const expr = first?.value;
  check(
    leaf.returnType === 'integer' &&
      first?.kind === 'Declaration' &&
      expr?.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(expr.operator)
  );
  const parameters = new Map(root.parameters.map((p) => [p.name, p.type]));
  const statements = [];
  function operand(call, prefix) {
    check(
      call.kind === 'Call' &&
        call.callee === leaf.name &&
        call.arguments.every((a) => parameters.get(a.name) === a.type)
    );
    const inputs = new Set(call.arguments.map((a) => a.name));
    const body = check(substitute(leaf, call));
    const last = body.pop();
    check(last?.kind === 'Return' && last.value);
    function rename(v) {
      check(v.kind !== 'Return');
      if (v.kind === 'CountingLoop') {
        return { ...v, variable: prefix + v.variable };
      }
      return v.name && !inputs.has(v.name)
        ? { ...v, name: prefix + v.name }
        : v;
    }
    const key = `${prefix}result`;
    statements.push(
      ...rewrite(body, rename),
      declare(key, 'integer', rewrite(last.value, rename))
    );
    return name(key);
  }
  const left = operand(expr.left, 'utleaf0x');
  const right = operand(expr.right, 'utleaf1x');
  statements.push({ ...first, value: { ...expr, left, right } }, ...rest);
  return { ...root, body: block(statements) };
}

function checkEmptyText(value, items, param) {
  let blank = value;
  if (items.length) {
    const [local] = items;
    check(
      items.length === 1 &&
        local.kind === 'Declaration' &&
        !local.mutable &&
        local.name !== param.name &&
        blank.kind === 'Name' &&
        blank.name === local.name
    );
    blank = local.value;
  }
  check(blank.kind === 'Text' && blank.value === '');
}

// Comparing a string with the empty string has the same ordering as
// comparing its scalar length with zero. Keep the comparison in SQLite.
function lengthTest(fn) {
  const [param] = fn.parameters;
  check(fn.parameters.length === 1 && param.type === 'text');
  const items = fn.body.statements.slice();
  const result = items.pop();
  const test = result?.value;
  check(result?.kind === 'Return' && test?.kind === 'Binary');
  const args = test.left.arguments;
  check(args?.[0]?.kind === 'Name' && args[0].name === param.name);
  if (test.left.kind === 'TextLength') {
    check(!items.length && args.length === 1);
  } else {
    check(
      test.left.kind === 'TextCompare' &&
        args.length === 2 &&
        test.right.kind === 'Number' &&
        test.right.value === 0
    );
    checkEmptyText(args[1], items, param);
  }
  check(test.right.kind === 'Number' && test.right.type === 'integer');
  return test;
}

function lengthPredicates(functions, calls) {
  const tests = new Map(functions.map((fn) => [fn.name, lengthTest(fn)]));
  check(tests.size === functions.length);
  const lengths = [];
  const key = 'utinputlengths';
  const branches = calls.map((item, i) => {
    const fn = check(functions.find((f) => f.name === item.condition?.callee));
    const [value] = argumentsOf(item, fn);
    lengths.push(number([...value].length));
    const condition = { ...tests.get(fn.name), left: at(key, number(i)) };
    return { ...item, condition };
  });
  return [vector(key, lengths), ...branches];
}

function specializedProgram(program, fn, statements) {
  const result = {
    ...program,
    functions: [],
    main: { ...program.main, statements },
  };
  if (fn.comments?.length) {
    result.comments = [...(program.comments ?? []), ...fn.comments];
  }
  return result;
}

export function specializeTextInputs(program, fields, onRejection) {
  if (program.functions.length > 2 || program.mainParameters?.length) {
    return;
  }
  try {
    check(
      program.functions.every((f) =>
        textFunction(f, fields, program.functions.length === 1)
      )
    );
    const calls = program.main.statements.filter(
      (s) => !['Blank', 'Comment'].includes(s.kind)
    );
    check(calls.length && calls.length <= 63);
    if (
      program.functions.length === 2 &&
      program.functions.every((fn) => fn.returnType === 'boolean')
    ) {
      const statements = lengthPredicates(program.functions, calls);
      return {
        ...program,
        functions: [],
        main: { ...program.main, statements },
      };
    }
    const target = (calls[0].value ?? calls[0].condition)?.callee;
    const root = check(program.functions.find((f) => f.name === target));
    const leaf = program.functions.find((f) => f !== root);
    const fn = expandRadixParser(leaf ? compose(root, leaf) : root);
    const statements = specialize(
      fn,
      calls.map((s) => argumentsOf(s, fn))
    );
    return specializedProgram(program, fn, statements);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    onRejection?.(error);
  }
}
