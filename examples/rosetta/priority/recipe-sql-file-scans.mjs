// Lower independent recipes that consume immutable file lines. Preserve
// input order and never index the JSON vector at or beyond its length.
const num = (n) => ['number', String(n)];
const binary = (op, left, right) => [op, { left, right }];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const step = (name, op = 'add') => ({
  kind: 'assign',
  name,
  value: binary(op, name, num(1)),
  body: [],
});
const branch = (condition, body) => ({ kind: 'if', condition, body });
const assign = (name, value) => ({ kind: 'assign', name, value, body: [] });

function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported file scan recipe');
  }
}
function mentions(value, name) {
  return (
    value &&
    typeof value === 'object' &&
    (same(value, name) || Object.values(value).some((v) => mentions(v, name)))
  );
}

// A loop over the original lines followed by a fixed literal tail can
// choose the row by index. No other view may observe the extended array.
function withTail(loop, array, values) {
  const size = ['length', { array }];
  const index = loop.variable;
  const [row, ...body] = loop.body;
  check(
    loop.kind === 'for' &&
      same(loop.start, num(0)) &&
      same(loop.last, binary('subtract', size, num(1))) &&
      row?.kind === 'declare' &&
      same(row.value, ['element', { array, index }]) &&
      !mentions(body, array)
  );
  const extra = values
    .slice(1)
    .map((value, i) =>
      branch(binary('equal', index, binary('add', size, num(i + 1))), [
        assign(row.name, value),
      ])
    );
  return {
    ...loop,
    last: binary('subtract', binary('add', size, num(values.length)), num(1)),
    body: [
      { ...row, value: values[0] },
      branch(binary('less', index, size), [assign(row.name, row.value)]),
      ...extra,
      ...body,
    ],
  };
}
function appended(main) {
  const [read, ...tail] = main;
  const values = [];
  while (tail[0]?.kind === 'array-append') {
    const item = tail.shift();
    check(
      same(item.array, read.name) &&
        item.value[0] === 'text' &&
        item.body.length === 0
    );
    values.push(item.value);
  }
  const i = tail.findIndex((item) => item.kind === 'for');
  check(
    i >= 0 &&
      values.length > 0 &&
      !mentions([...tail.slice(0, i), ...tail.slice(i + 1)], read.name)
  );
  tail[i] = withTail(tail[i], read.name, values);
  return [read, ...tail];
}

function checkGroup(rows, flush, start, pos) {
  check(
    flush.kind === 'if' &&
      flush.body.length === 1 &&
      flush.body[0].kind === 'print-line' &&
      rows.kind === 'for' &&
      same(rows.start, start) &&
      same(rows.last, binary('subtract', pos, num(1)))
  );
}

// Fuse the search for a blank line and the subsequent pass over the
// paragraph. An extra blank at EOF flushes the final unterminated group.
function paragraphs([read, init, loop]) {
  const array = read.name;
  const size = ['length', { array }];
  const pos = init.name;
  const test = binary('less', pos, size);
  const empty = ['text', ''];
  const content = binary(
    'not-equal',
    ['element', { array, index: pos }],
    empty
  );
  const [begin, skip, ...rest] = loop.body;
  check(
    read.kind === 'declare' &&
      init.kind === 'declare' &&
      same(init.value, num(0)) &&
      same(loop.condition, test) &&
      begin.kind === 'declare' &&
      same(begin.value, pos) &&
      skip.kind === 'while' &&
      same(skip.condition, binary('and', test, content)) &&
      same(skip.body, [step(pos)]) &&
      same(rest.pop(), step(pos))
  );
  const flush = rest.pop();
  const rows = rest.pop();
  checkGroup(rows, flush, begin.name, pos);
  const [line, ...body] = rows.body;
  const local = [...rest, ...body, flush];
  check(
    rest.length > 0 &&
      rest.every(
        (item) =>
          item.kind === 'declare' && ['number', 'text'].includes(item.value[0])
      ) &&
      [pos, array, begin.name, rows.variable].every(
        (key) => !mentions(local, key)
      )
  );
  const reset = rest.map((item) => assign(item.name, item.value));
  check(
    same(flush.condition, binary('equal', rest[0].name, num(1))) &&
      same(rest[0].value, num(0))
  );
  const fused = {
    ...rows,
    start: num(0),
    last: binary('subtract', size, num(1)),
    body: [
      line,
      branch(binary('not-equal', line.name, empty), body),
      { kind: 'else', body: [flush, ...reset] },
    ],
  };
  return [read, ...rest, withTail(fused, array, [empty])];
}

export function fileRows(main) {
  if (main[0]?.value?.[0] === 'read-file-lines') {
    if (main[1]?.kind === 'array-append') {
      return appended(main);
    }
    if (
      main.length === 3 &&
      main[2].kind === 'while' &&
      main[2].body.length >= 6
    ) {
      return paragraphs(main);
    }
  }
  return main;
}

// A pure scalar test can be retried after it becomes false. No following
// iteration can change it. Bound attempts by the initial distance between
// the two positions and require progress on every active iteration.
function advancing(items, key, op) {
  let advanced = false;
  for (const item of items) {
    if (same(item.name, key)) {
      check(op && same(item, step(key, op)));
      advanced = true;
    }
    if (item.body.length) {
      advancing(item.body, key, op);
    }
  }
  return advanced;
}

// Retrying a failed guard is only safe for expressions without I/O.
function pure(term) {
  if (!term || typeof term !== 'object') {
    return true;
  }
  if (
    Array.isArray(term) &&
    typeof term[0] === 'string' &&
    /^(?:read-|try-|is-|list-|file-|real-path|process-)/u.test(term[0])
  ) {
    return false;
  }
  return Object.values(term).every(pure);
}

function directScan(op, right, end, stream, body) {
  if (op === 'less') {
    return (
      (right[0] === 'number' && Number(end) <= 4096) ||
      stream.textLengths.has(end)
    );
  }
  return op === 'greater' && end === '0' && body.length === 1;
}

function firstTest(test) {
  while (test[0] === 'and') {
    test = test[1].left;
  }
  return test;
}

export function fileCursor(stream, item, scope, visit) {
  const [op, { left, right }] = firstTest(item.condition);
  const forward = op === 'less';
  if (
    !['less', 'greater', 'greater-or-equal'].includes(op) ||
    left?.[0] !== 'name' ||
    !['number', 'name'].includes(right?.[0])
  ) {
    return false;
  }
  if (right[0] === 'name') {
    advancing(item.body, right);
    check(!same(right, left));
  }
  check(pure(item.condition));
  if (!advancing(item.body, left, forward ? 'add' : 'subtract')) {
    return false;
  }
  const [type, guard] = stream.term(item.condition, scope);
  const [kind, pos] = stream.term(left, scope);
  const [other, end] = stream.term(right, scope);
  check(type === 'b' && kind === 'i' && other === 'i');
  // Keep direct scalar scans where the planner can verify each step.
  if (directScan(op, right, end, stream, item.body)) {
    const next = stream.rows.length;
    stream.branch(guard, () => {
      visit(item.body);
      stream.emit({ next });
    });
    return true;
  }
  // Count from the negative initial distance to zero so that the
  // cursor can change without altering the number of attempts.
  const remaining =
    op === 'greater-or-equal' ? `((${end} - ${pos}) - 1)` : `(${end} - ${pos})`;
  const key = stream.column('i');
  stream.emit({ key, value: forward ? pos : remaining });
  const next = stream.rows.length;
  stream.branch(`(${key} < ${forward ? end : 0})`, () => {
    stream.branch(guard, () => visit(item.body));
    stream.emit({ key, value: `(${key} + 1)`, next });
  });
  return true;
}
