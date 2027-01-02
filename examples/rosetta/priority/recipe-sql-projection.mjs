// Recognize a final, side-effect-free traversal of a numeric vector. The
// SQL reader can interpolate at most 32 parts per output, so infer possible
// widths from the input shapes, never from the values computed by the loop.
const is = (term, kind, value) => term?.[0] === kind && term[1] === value;
const named = (term, name) => is(term, 'name', name);

function separator(item, counter, result) {
  const append = item.body[0];
  if (
    item.kind !== 'if' ||
    item.body.length !== 1 ||
    append.kind !== 'assign' ||
    !named(append.name, result) ||
    append.value[0] !== 'add' ||
    !named(append.value[1].left, result) ||
    append.value[1].right[0] !== 'text'
  ) {
    return;
  }
  const delimiter = append.value[1].right[1];
  const test = item.condition;
  const positive = test[0] === 'and' ? test[1].left : test;
  if (
    positive[0] !== 'greater' ||
    !named(positive[1].left, counter) ||
    !is(positive[1].right, 'number', '0')
  ) {
    return;
  }
  if (test === positive) {
    return { delimiter };
  }
  return gridSeparator(test[1].right, counter, delimiter);
}

function gridSeparator([comparison, check], counter, delimiter) {
  if (
    delimiter !== '\n' ||
    comparison !== 'equal' ||
    !is(check.right, 'number', '0') ||
    check.left[0] !== 'remainder'
  ) {
    return;
  }
  const { left, right } = check.left[1];
  if (
    named(left, counter) &&
    right[0] === 'number' &&
    /^[1-9]\d*$/u.test(right[1])
  ) {
    return { delimiter: '', stride: Number(right[1]) };
  }
}

function projectedArray(loop, result, operator) {
  const [, value, join] = loop.body;
  const append = join ?? value;
  if (
    append.kind !== 'assign' ||
    !named(append.name, result) ||
    append.value[0] !== operator ||
    !named(append.value[1].left, result)
  ) {
    return;
  }
  const right = append.value[1].right;
  if (join && (value.kind !== 'declare' || !named(right, value.name[1]))) {
    return;
  }
  const element = join ? value.value : right;
  if (
    element[0] === 'element' &&
    named(element[1].index, loop.variable[1]) &&
    element[1].array[0] === 'name'
  ) {
    return element[1].array[1];
  }
}

function rebinds(items = [], name) {
  return items.some(
    (item) =>
      (item.kind !== 'set-element' && named(item.name, name)) ||
      rebinds(item.body, name)
  );
}

// Scalar constants broadcast over the arguments of a closed call batch.
// Keep lengths paired by call so dissimilar shapes do not inflate the bound.
function combineWidths([kind, operands], items, args) {
  const a = vectorWidths(operands.left, items, args);
  const b = vectorWidths(operands.right, items, args);
  if (!a || !b) {
    return;
  }
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => {
    const x = a[i] ?? a[0];
    const y = b[i] ?? b[0];
    if (kind === 'integer-divide') {
      return Math.trunc(x / y);
    }
    if (kind === 'subtract') {
      return x - y;
    }
    return kind === 'add' ? x + y : x * y;
  });
}

const arithmetic = ['add', 'subtract', 'multiply', 'integer-divide'];

// Text inputs are packed as Unicode code points. Their logical lengths
// exclude the padding between calls and are already available per input.
export function inputLength(term) {
  if (term?.[0] !== 'call' || term[1].callee[1] !== 'scalar-length') {
    return;
  }
  const args = term[1].arguments[1];
  if (args.length === 1 && args[0][0] === 'name') {
    return args[0][1];
  }
}

function measuredInput(term) {
  if (term[0] === 'length' && term[1].array[0] === 'name') {
    return term[1].array[1];
  }
  return inputLength(term);
}

// A field copied at function entry sees the original input, before
// a mutation or an alias can change the supplied vector.
function entryWidths(declaration, items, args, name) {
  if (declaration !== items[0] || rebinds(items.slice(1), name)) {
    return;
  }
  const { array, index } = declaration.value[1];
  if (array[0] === 'name' && index[0] === 'number') {
    const rows = args.get(array[1])?.rows;
    const position = Number(index[1]);
    if (
      Number.isSafeInteger(position) &&
      position >= 0 &&
      rows?.every((row) => Object.hasOwn(row, position))
    ) {
      return rows.map((row) => Number(row[position]));
    }
  }
}

export function vectorWidths(term, items, args) {
  if (arithmetic.includes(term[0])) {
    return combineWidths(term, items, args);
  }
  if (term[0] === 'number') {
    return [Number(term[1])];
  }
  const input = measuredInput(term);
  if (input && !rebinds(items, input)) {
    return args.get(input)?.lengths;
  }
  if (term[0] !== 'name') {
    return;
  }
  const name = term[1];
  const declaration = items.find(
    (item) => item.kind === 'declare' && named(item.name, name)
  );
  if (!declaration) {
    if (!rebinds(items, name)) {
      return args.get(name)?.numbers;
    }
    return;
  }
  if (declaration.value[0] === 'element') {
    return entryWidths(declaration, items, args, name);
  }
  if (
    !rebinds(
      items.filter((item) => item !== declaration),
      name
    ) &&
    (measuredInput(declaration.value) ||
      ['number', ...arithmetic].includes(declaration.value[0]))
  ) {
    return vectorWidths(
      declaration.value,
      items.slice(0, items.indexOf(declaration)),
      args
    );
  }
}

function contiguous(loop) {
  return (
    loop?.kind === 'for' &&
    !loop.step &&
    is(loop.start, 'number', '0') &&
    loop.last?.[0] === 'subtract' &&
    is(loop.last[1].right, 'number', '1') &&
    [2, 3].includes(loop.body.length)
  );
}

export function orderedJoin(body, operator) {
  const [initial, loop, ret] = body.slice(-3);
  if (
    initial?.kind !== 'declare' ||
    !is(initial.value, 'text', '') ||
    !contiguous(loop) ||
    ret?.kind !== 'return-value' ||
    !named(ret.value, initial.name[1])
  ) {
    return;
  }
  const result = initial.name[1];
  const array = projectedArray(loop, result, operator);
  const split = separator(loop.body[0], loop.variable[1], result);
  if (!array || !split) {
    return;
  }
  return { array, size: loop.last[1].left, ...split };
}

function canReturn(item) {
  return item.kind === 'return-value' || item.body?.some(canReturn);
}

export function vectorProjection(body) {
  const split = orderedJoin(body, 'join');
  if (!split || body.slice(0, -3).some(canReturn)) {
    return;
  }
  const items = guardedReads(body.slice(0, -3));
  const { size } = split;
  return {
    items,
    ...split,
    widths: (args) => vectorWidths(size, items, args),
  };
}

// Preserve short circuiting when a cursor bounds a read from the same
// vector the loop mutates. Keep the cursor test on the backward edge.
const inverse = new Map([
  ['greater', 'less-or-equal'],
  ['less', 'greater-or-equal'],
  ['greater-or-equal', 'less'],
  ['less-or-equal', 'greater'],
  ['equal', 'not-equal'],
  ['not-equal', 'equal'],
]);
function guardedReads(items) {
  return items.map((item) => {
    if (!item.body.length) {
      return item;
    }
    const body = guardedReads(item.body);
    if (item.kind !== 'while' || item.condition[0] !== 'and') {
      return { ...item, body };
    }
    const { left, right } = item.condition[1];
    const opposite = inverse.get(right[0]);
    if (!opposite) {
      return { ...item, body };
    }
    const stop = {
      kind: 'if',
      condition: [opposite, right[1]],
      body: [{ kind: 'break-loop', body: [] }],
    };
    return { ...item, condition: left, body: [stop, ...body] };
  });
}
