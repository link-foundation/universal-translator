// A counted producer may append a different number of integers for each
// input item. Reserve the maximum but keep a separate logical length.
// A later reverse scan can only visit the initialized prefix.
import { reserveAppends } from './recipe-appends.mjs';

const number = (n) => ['number', String(n)];
const named = (value, key) => value?.[0] === 'name' && value[1] === key;
const natural = (value) =>
  value?.[0] === 'number' && /^\d+$/u.test(value[1]) ? Number(value[1]) : NaN;

function mentions(value, key) {
  return (
    value &&
    typeof value === 'object' &&
    (named(value, key) || Object.values(value).some((v) => mentions(v, key)))
  );
}

function tripCount([, kind, { start, last, variable, step, end }], vector) {
  if (
    kind !== 'for' ||
    natural(start) !== 0 ||
    step ||
    end ||
    last?.[0] !== 'subtract' ||
    natural(last[1].right) !== 1 ||
    named(variable, vector)
  ) {
    return NaN;
  }
  return natural(last[1].left);
}

function capacity(rows, vector, size) {
  const [depth, , { variable }] = rows[0];
  const iterations = tripCount(rows[0], vector);
  if (!(iterations > 0)) {
    return;
  }
  let writes = 0;
  const parents = [];
  for (const [level, op, fields] of rows.slice(1)) {
    parents.length = level - depth - 1;
    if (op === 'array-append') {
      if (
        !named(fields.array, vector) ||
        mentions(fields.value, vector) ||
        !parents.every((p) => ['if', 'else'].includes(p))
      ) {
        return;
      }
      writes++;
    } else if (mentions(fields, vector) || named(fields.name, variable[1])) {
      return;
    }
    parents.push(op);
  }
  const slots = size + iterations * writes;
  if (writes && slots <= 64) {
    return slots;
  }
}

function expand([level, op, fields], used) {
  if (op !== 'array-append') {
    return [[level, op, fields]];
  }
  return [
    [
      level,
      'set-element',
      { name: fields.array, index: used, value: fields.value },
    ],
    [
      level,
      'assign',
      { name: used, value: ['add', { left: used, right: number(1) }] },
    ],
  ];
}

function scanEnd(rows, start, depth, name) {
  const loop = rows[start + 1];
  if (loop?.[0] !== depth || loop[1] !== 'while') {
    return;
  }
  const [comparison, test] = loop[2].condition;
  if (
    comparison !== 'greater' ||
    !named(test.left, name[1]) ||
    natural(test.right) !== 0
  ) {
    return;
  }
  let end = start + 2;
  while (rows[end]?.[0] > depth) {
    end++;
  }
  const [level, op, update] = rows[end - 1];
  if (
    level !== depth + 1 ||
    op !== 'assign' ||
    !named(update.name, name[1]) ||
    update.value[0] !== 'subtract' ||
    !named(update.value[1].left, name[1]) ||
    ![1, 2].includes(natural(update.value[1].right))
  ) {
    return;
  }
  return end;
}

function readsPrefix(rows, vector, cursor) {
  function valid(term) {
    if (!term || typeof term !== 'object') {
      return true;
    }
    if (term[0] === 'element' && named(term[1].array, vector)) {
      const { index } = term[1];
      return (
        named(index, cursor) ||
        (index[0] === 'subtract' &&
          named(index[1].left, cursor) &&
          natural(index[1].right) === 1)
      );
    }
    return !named(term, vector) && Object.values(term).every(valid);
  }
  return rows.every(
    ([, , fields]) =>
      !named(fields.name, cursor) &&
      !named(fields.variable, cursor) &&
      valid(fields)
  );
}

function reverseScan(rows, vector, used) {
  const start = rows.findIndex(([, , fields]) => mentions(fields, vector));
  if (start < 0) {
    return;
  }
  const [depth, kind, { name, value }] = rows[start];
  if (
    kind !== 'declare' ||
    value[0] !== 'subtract' ||
    value[1].left[0] !== 'length' ||
    !named(value[1].left[1].array, vector) ||
    natural(value[1].right) !== 1 ||
    name[0] !== 'name' ||
    name[1] === vector
  ) {
    return;
  }
  const end = scanEnd(rows, start, depth, name);
  if (
    !end ||
    !readsPrefix(rows.slice(start + 2, end - 1), vector, name[1]) ||
    mentions(rows.slice(end), vector)
  ) {
    return;
  }
  return [
    ...rows.slice(0, start),
    [
      depth,
      'declare',
      { name, value: ['subtract', { left: used, right: number(1) }] },
    ],
    ...rows.slice(start + 1),
  ];
}

function reservePrefix(rows, index) {
  const [depth, , { name, value }] = rows[index];
  const vector = name[1];
  const seed = value[1].elements[1];
  const used = ['name', 'ut_used'];
  if (
    !seed.length ||
    !seed.every((n) => natural(n) === 0) ||
    mentions(rows, used[1]) ||
    mentions(rows.slice(0, index), vector) ||
    rows[index + 1]?.[0] !== depth
  ) {
    return;
  }
  let end = index + 2;
  while (rows[end]?.[0] > depth) {
    end++;
  }
  const producer = rows.slice(index + 1, end);
  const size = capacity(producer, vector, seed.length);
  if (!size) {
    return;
  }
  const tail = reverseScan(rows.slice(end), vector, used);
  if (tail) {
    return [
      ...rows.slice(0, index),
      [
        depth,
        'declare',
        {
          name,
          value: ['new-array', { length: number(size), fill: number(0) }],
        },
      ],
      [depth, 'declare', { name: used, value: number(seed.length) }],
      ...producer.flatMap((row) => expand(row, used)),
      ...tail,
    ];
  }
}

export function reserveSqlAppends(rows) {
  const append = rows.find(([, op]) => op === 'array-append');
  if (append) {
    const vector = append[2].array[1];
    const index = rows.findIndex(
      ([, op, a]) =>
        op === 'declare' && named(a.name, vector) && a.value[0] === 'array'
    );
    if (index >= 0) {
      const expanded = reservePrefix(rows, index);
      if (expanded) {
        return expanded;
      }
    }
  }
  return reserveAppends(rows);
}
