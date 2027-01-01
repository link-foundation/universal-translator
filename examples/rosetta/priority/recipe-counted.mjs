// A loop with a fixed number of writes per iteration can use exact storage.
// No length or alias of the partially filled vector may escape the loop.
const number = (n) => ['number', String(n)];
const binary = (kind, left, right) => [kind, { left, right }];
const named = (term, id) => term?.[0] === 'name' && term[1] === id;
const natural = ([kind, n] = []) =>
  kind === 'number' && /^\d+$/u.test(n) && Number.isSafeInteger(Number(n))
    ? Number(n)
    : NaN;

function initialElements([kind, fields]) {
  if (
    kind === 'array' &&
    fields.elements[1].every((item) => Number.isSafeInteger(natural(item)))
  ) {
    return fields.elements[1];
  }
  if (
    kind === 'new-array' &&
    natural(fields.length) === 0 &&
    natural(fields.fill) === 0
  ) {
    return [];
  }
}

function iterationCount([op, operands], counter, first, vector, size, writes) {
  if (!['less', 'less-or-equal'].includes(op)) {
    return NaN;
  }
  const { left, right } = operands;
  const stop = natural(right) + Number(op === 'less-or-equal');
  if (named(left, counter)) {
    return stop - first;
  }
  if (left[0] === 'length' && named(left[1].array, vector)) {
    return Math.ceil((stop - size) / writes);
  }
  return NaN;
}

function increment([, kind, fields], counter) {
  return (
    kind === 'assign' &&
    named(fields.name, counter) &&
    fields.value[0] === 'add' &&
    named(fields.value[1].left, counter) &&
    natural(fields.value[1].right) === 1
  );
}

function checkBody(body, vector, counter, first, size) {
  const integers = new Set([counter]);
  function known([kind, a]) {
    if (kind === 'name') {
      return integers.has(a);
    }
    if (['add', 'multiply', 'subtract'].includes(kind)) {
      return known(a.left) && known(a.right);
    }
    if (kind === 'element' && named(a.array, vector) && first < size) {
      // The counter grows by one. The initialized prefix grows by at
      // least one, so a valid counter offset stays in bounds.
      const [key, index] = a.index;
      return (
        named(a.index, counter) ||
        (key === 'subtract' &&
          named(index.left, counter) &&
          natural(index.right) <= first)
      );
    }
    return Number.isSafeInteger(natural([kind, a]));
  }
  for (const [, kind, a] of body) {
    if (
      kind === 'declare' &&
      a.name[0] === 'name' &&
      !integers.has(a.name[1]) &&
      a.name[1] !== vector &&
      known(a.value)
    ) {
      integers.add(a.name[1]);
    } else if (
      kind !== 'array-append' ||
      !named(a.array, vector) ||
      !known(a.value)
    ) {
      return false;
    }
  }
  return true;
}

function loopRows(rows, start, vector) {
  const [depth, , seed] = rows[start];
  const initial = initialElements(seed.value);
  const init = rows[start + 1];
  const loop = rows[start + 2];
  if (
    !initial ||
    init?.[0] !== depth ||
    init[1] !== 'declare' ||
    loop?.[0] !== depth ||
    loop[1] !== 'while'
  ) {
    return;
  }
  const counter = init[2].name;
  const first = natural(init[2].value);
  let end = start + 3;
  while (rows[end]?.[0] > depth) {
    end++;
  }
  const body = rows.slice(start + 3, end - 1);
  const plan = countedPlan({
    body,
    loop,
    vector,
    depth,
    initial,
    counter,
    first,
    last: rows[end - 1],
  });
  if (!plan) {
    return;
  }
  const { size, iterations, writes } = plan;
  const store = (level, index, value) => [
    level,
    'set-element',
    { name: seed.name, index, value },
  ];
  const offset = first ? binary('subtract', counter, number(first)) : counter;
  const base =
    writes === 1 ? offset : binary('multiply', offset, number(writes));
  let index = initial.length;
  const filled = body.map((row) => {
    if (row[1] !== 'array-append') {
      return row;
    }
    const position = index ? binary('add', base, number(index)) : base;
    index++;
    return store(depth + 1, position, row[2].value);
  });
  return [
    ...rows.slice(0, start),
    [
      depth,
      'declare',
      {
        name: seed.name,
        value: ['new-array', { length: number(size), fill: number(0) }],
      },
    ],
    ...initial.map((value, i) => store(depth, number(i), value)),
    init,
    [
      depth,
      'while',
      { condition: binary('less', counter, number(first + iterations)) },
    ],
    ...filled,
    ...rows.slice(end - 1),
  ];
}

function countedPlan({
  body,
  loop,
  vector,
  depth,
  initial,
  counter,
  first,
  last,
}) {
  const writes = body.filter(([, key]) => key === 'array-append').length;
  if (
    !writes ||
    counter[0] !== 'name' ||
    last[0] !== depth + 1 ||
    counter[1] === vector ||
    !Number.isSafeInteger(first) ||
    body.some(([level]) => level !== depth + 1)
  ) {
    return;
  }
  const iterations = iterationCount(
    loop[2].condition,
    counter[1],
    first,
    vector,
    initial.length,
    writes
  );
  const size = initial.length + iterations * writes;
  if (!Number.isFinite(iterations)) {
    return;
  }
  // A recognized counted loop must prove progress and initialized reads.
  // Falling back to copying would hide an invalid index or a stalled loop.
  if (
    !increment(last, counter[1]) ||
    !checkBody(body, vector, counter[1], first, initial.length)
  ) {
    throw new Error('Unsupported array-append recipe in counted loop');
  }
  if (!(
    iterations > 0 &&
    size <= 4096 &&
    Number.isSafeInteger(first + iterations)
  )) {
    return;
  }
  return { size, iterations, writes };
}

export function reserveCounted(rows, vector) {
  const start = rows.findIndex(
    ([, kind, a]) => kind === 'declare' && named(a.name, vector)
  );
  if (start < 0) {
    return;
  }
  const reserved = loopRows(rows, start, vector);
  if (reserved && !reserved.some(([, kind]) => kind === 'array-append')) {
    return reserved;
  }
}
