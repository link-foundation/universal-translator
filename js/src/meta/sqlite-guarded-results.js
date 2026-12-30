// Lower eager calls in interpolated results to scalar branches. Each argument
// is evaluated once, and only the selected arm computes a result.
import { block, name, node, number, rewrite, walk } from './tree.js';

function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported SQLite result helper');
  }
}
const variable = (key, value) =>
  node('Declaration', { name: key, type: 'integer', mutable: true, value });
const assign = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });

function selectResult(leaf, output, input) {
  const key = leaf.parameters[0].name;
  const statements = rewrite(leaf.body, (part) => {
    if (part.kind === 'Name') {
      check(part.name === key);
      return name(input);
    }
    check(
      ['Block', 'If', 'Number', 'Binary', 'Return', 'Unary'].includes(part.kind)
    );
    return part;
  }).statements;
  const fallback = statements.pop();
  check(
    fallback?.kind === 'Return' && fallback.value && statements.length <= 8
  );
  let tail = assign(output, fallback.value);
  for (const guard of statements.reverse()) {
    const body = guard.then?.statements;
    check(
      guard.kind === 'If' &&
        !guard.otherwise &&
        body?.length === 1 &&
        body[0].kind === 'Return' &&
        body[0].value
    );
    tail = {
      ...guard,
      then: block([assign(output, body[0].value)]),
      otherwise: block([tail]),
    };
  }
  return tail;
}

export function guardedResults(root, leaf) {
  check(leaf.parameters.length === 1 && root.name !== leaf.name);
  walk(root, (v) => check(!/^utleaf/u.test(v.name ?? v.variable)));
  const items = root.body.statements.slice();
  const last = items.pop();
  check(last.value?.kind === 'Interpolation');
  let calls = 0;
  const parts = last.value.parts.map((value) => {
    if (value.kind !== 'Call') {
      return value;
    }
    check(
      value.callee === leaf.name && value.arguments.length === 1 && ++calls <= 8
    );
    const input = `utleafinput${calls}`;
    const result = `utleafresult${calls}`;
    items.push(
      variable(input, value.arguments[0]),
      variable(result, number(0)),
      selectResult(leaf, result, input)
    );
    return name(result);
  });
  check(calls);
  items.push({ ...last, value: { ...last.value, parts } });
  return { ...root, body: block(items) };
}

// A long input table can contain repeated runs or a repeating sequence.
// Check all entries before switching to a quotient or remainder index.
export function compactColumn(values, cursor) {
  if (values.length <= 64) {
    return { elements: values, index: cursor };
  }
  check(
    values.every(
      (v) => Number.isSafeInteger(v.value) && !Object.is(v.value, -0)
    )
  );
  const first = values[0];
  const operation = (operator, right) =>
    node('Binary', { operator, left: cursor, right: number(right) });
  if (values.every((v, j) => v.value === first.value + j)) {
    return {
      value: node('Binary', { operator: 'add', left: first, right: cursor }),
    };
  }
  for (let n = 1; n <= 64; n++) {
    if (values.every((v, j) => v.value === values[j % n].value)) {
      return { elements: values.slice(0, n), index: operation('remainder', n) };
    }
  }
  const run = values.findIndex((v) => v.value !== first.value);
  check(
    run > 1 &&
      Math.ceil(values.length / run) <= 64 &&
      values.every((v, j) => v.value === values[j - (j % run)].value)
  );
  return {
    elements: values.filter((v, j) => j % run === 0),
    index: operation('divide', run),
  };
}
