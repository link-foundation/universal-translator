import { orderedJoin } from './recipe-sql-projection.mjs';

// An append-only array joined in insertion order need not be materialized.
// Copy each string into the result immediately, while its source still
// holds the original value. The count (not the output length) tells us
// whether to print the separator, including after an empty element.
const is = (term, kind, value) => term?.[0] === kind && term[1] === value;
const named = (term, name) => is(term, 'name', name);
const one = (term) => is(term, 'number', '1');
const zero = (term) => is(term, 'number', '0');

function inputLength(term) {
  if (term?.[0] !== 'call' || term[1].callee[1] !== 'scalar-length') {
    return;
  }
  const args = term[1].arguments[1];
  if (args.length === 1 && args[0][0] === 'name') {
    return args[0][1];
  }
}

function capacity(item, array, inputs) {
  if (
    item?.kind !== 'declare' ||
    !named(item.name, array) ||
    item.value[0] !== 'new-array'
  ) {
    return;
  }
  const { fill, length } = item.value[1];
  if (fill[0] !== 'text' || length[0] !== 'add' || !one(length[1].right)) {
    return;
  }
  const input = inputLength(length[1].left);
  if (
    inputs
      .get(input)
      ?.lengths?.every((n) => Number.isSafeInteger(n) && n >= 0 && n < 1024)
  ) {
    return input;
  }
}

function countedScan(item, input) {
  return (
    item.kind === 'for' &&
    !item.step &&
    zero(item.start) &&
    item.last[0] === 'subtract' &&
    one(item.last[1].right) &&
    inputLength(item.last[1].left) === input
  );
}

function increment(item, count) {
  if (
    item?.kind !== 'assign' ||
    !named(item.name, count) ||
    item.value[0] !== 'add'
  ) {
    return false;
  }
  const { left, right } = item.value[1];
  return named(left, count) && one(right);
}

function mentions(value, names) {
  return (
    value &&
    typeof value === 'object' &&
    ((value[0] === 'name' && names.has(value[1])) ||
      Object.values(value).some((v) => mentions(v, names)))
  );
}

function producer({ array, count, input, result, separator }) {
  const hidden = new Set([array, count, result[1]]);
  function append(item, next) {
    return (
      named(item.index, count) &&
      increment(next, count) &&
      !mentions(item.value, hidden) &&
      ['text', 'name'].includes(item.value[0])
    );
  }
  function unaffected(item) {
    return (
      !mentions(item, hidden) &&
      !named(item.name, input) &&
      !named(item.variable, input)
    );
  }
  function rewrite(items, inside = false) {
    const rows = [];
    let writes = 0;
    let scans = 0;
    for (let i = 0; i < items.length; i++) {
      const { body, ...item } = items[i];
      if (item.kind === 'set-element' && named(item.name, array)) {
        if (!append(item, items[i + 1])) {
          return;
        }
        writes++;
        rows.push(
          separator,
          {
            kind: 'assign',
            name: result,
            value: ['add', { left: result, right: item.value }],
            body: [],
          },
          items[++i]
        );
        continue;
      }
      if (!unaffected(item)) {
        return;
      }
      const scan = countedScan(item, input);
      if (scan) {
        if (inside || ++scans > 1) {
          return;
        }
      } else if (!['declare', 'assign', 'if', 'else'].includes(item.kind)) {
        return;
      }
      const nested = rewrite(body, true);
      if (!nested) {
        return;
      }
      if (!scan) {
        writes += nested.writes;
      }
      rows.push({ ...item, body: nested.rows });
    }
    // At most one write in each iteration and one outside the scan.
    if (writes <= 1) {
      return { rows, writes };
    }
  }
  return rewrite;
}

export function streamTextArray(body, inputs) {
  const join = orderedJoin(body, 'add');
  if (!join || join.stride || join.size[0] !== 'name') {
    return;
  }
  const { array, size } = join;
  const count = size[1];
  const [allocate, init] = body;
  const input = capacity(allocate, array, inputs);
  if (
    !input ||
    init.kind !== 'declare' ||
    !named(init.name, count) ||
    !zero(init.value)
  ) {
    return;
  }
  const [output, loop, ret] = body.slice(-3);
  const result = output.name;
  const locals = [array, count, result[1], loop.variable[1]];
  if (
    loop.body.length !== 2 ||
    new Set(locals).size !== locals.length ||
    locals.some((key) => inputs.has(key))
  ) {
    return;
  }
  const separator = {
    ...loop.body[0],
    condition: ['greater', { left: size, right: ['number', '0'] }],
  };
  const rewrite = producer({ array, count, input, result, separator });
  const streamed = rewrite(body.slice(2, -3));
  if (streamed) {
    return [init, output, ...streamed.rows, ret];
  }
}
