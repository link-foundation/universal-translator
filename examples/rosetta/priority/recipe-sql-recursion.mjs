// Lower a pure in-order text fold to an explicit stack. Only the ancestors
// whose right child is pending need storage. The input bounds the stack,
// while the SQL reader independently verifies the whole execution budget.
const named = (term, name) => term?.[0] === 'name' && term[1] === name;
const integer = ([kind, value]) =>
  kind === 'number' && /^-?\d+$/u.test(value) && Number.isSafeInteger(+value);

function terms([kind, value]) {
  return kind === 'join'
    ? [...terms(value.left), ...terms(value.right)]
    : [[kind, value]];
}

function baseCase(row, level, n) {
  const [op, args] = row.condition;
  if (
    op === 'equal' &&
    named(args.left, level) &&
    args.right[0] === 'number' &&
    args.right[1] === String(n) &&
    row.body.length === 1 &&
    row.body[0].kind === 'return-value'
  ) {
    return row.body[0].value;
  }
}

function child([kind, call], name, params) {
  if (kind !== 'call' || !named(call.callee, name)) {
    return;
  }
  const args = call.arguments[1];
  const [op, delta] = args[0] ?? [];
  if (
    args.length === params.length &&
    op === 'subtract' &&
    named(delta.left, params[0]) &&
    delta.right[0] === 'number' &&
    delta.right[1] === '1' &&
    args
      .slice(1)
      .every(([type, key]) => type === 'name' && params.includes(key))
  ) {
    return args;
  }
}

function inOrder(parts, [item, left, right]) {
  return (
    parts.length === 5 &&
    named(parts[0], left) &&
    parts[1][0] === 'text' &&
    named(parts[2], item) &&
    parts[3][0] === 'text' &&
    named(parts[4], right)
  );
}

function textFold(fn, params) {
  if (
    fn.body.map((row) => row.kind).join(' ') !==
    'if declare if declare declare return-value'
  ) {
    return;
  }
  const [zero, item, one, first, last, result] = fn.body;
  const locals = [item, first, last].map((row) => row.name[1]);
  const empty = baseCase(zero, params[0], 0);
  const parts = terms(result.value);
  if (
    new Set([...params, ...locals]).size !== params.length + locals.length ||
    empty?.[0] !== 'text' ||
    empty[1] !== '' ||
    !named(baseCase(one, params[0], 1), locals[0]) ||
    item.value[0] !== 'join' ||
    !terms(item.value).every(
      ([type, key]) =>
        type === 'text' || (type === 'name' && params.includes(key))
    ) ||
    !inOrder(parts, locals)
  ) {
    return;
  }
  const left = child(first.value, fn.name[1], params);
  const right = child(last.value, fn.name[1], params);
  if (left && right) {
    return { left, right, item: item.value, before: parts[1], after: parts[3] };
  }
}

// Evaluate all child arguments before replacing any parent bindings.
function descend(flow, frame, args) {
  const values = args.map((arg) => flow.bind(flow.expression(arg, frame)));
  for (const [i, key] of [...frame.values()].entries()) {
    flow.emit({ key, value: values[i] });
  }
}

function traverse(flow, frame, stack, fold) {
  const level = frame.values().next().value;
  const depth = flow.bind('0');
  const result = flow.bind("''");
  const running = flow.bind('1');
  const start = flow.steps.length;
  const loop = flow.emit({ test: `(${running} = 1)` });
  const inner = flow.emit({ test: `(${level} > 1)` });
  const keys = [...frame.values()];
  keys.forEach((key, i) => flow.arrayWrite(stack[i], depth, key));
  flow.emit({ key: depth, value: `(${depth} + 1)` });
  descend(flow, frame, fold.left);
  const skip = flow.emit({});
  inner.next = flow.steps.length;
  const leaf = flow.emit({ test: `(${level} = 1)` });
  const append = (term) => {
    const prefix = ['name', result];
    const value = flow.join({ left: prefix, right: term }, (part) =>
      part === prefix ? result : flow.expression(part, frame)
    );
    flow.emit({ key: result, value });
  };
  append(fold.item);
  leaf.next = flow.steps.length;
  const pending = flow.emit({ test: `(${depth} > 0)` });
  flow.emit({ key: depth, value: `(${depth} - 1)` });
  keys.forEach((key, i) =>
    flow.emit({ key, value: flow.element(stack[i], depth) })
  );
  append(fold.before);
  append(fold.item);
  append(fold.after);
  descend(flow, frame, fold.right);
  const again = flow.emit({});
  pending.next = flow.steps.length;
  flow.emit({ key: running, value: '0' });
  again.next = flow.steps.length;
  skip.next = flow.steps.length;
  flow.emit({ next: start });
  loop.next = flow.steps.length;
  return result;
}

export function textRecursion(flow, fn, body) {
  const params = fn.parameters[1].map(([, key]) => key);
  const fold = textFold(fn, params);
  if (!fold || body.length > 64) {
    return false;
  }
  const calls = body.map(({ value }) => value[1].arguments[1]);
  if (
    !calls.every(
      (args) => args.every(integer) && +args[0][1] >= 0 && +args[0][1] <= 8
    )
  ) {
    return false;
  }
  const height = Math.max(1, ...calls.map((args) => +args[0][1]));
  const columns = params.map((_, i) =>
    flow.column(calls.map((args) => +args[i][1]))
  );
  const stack = params.map(() => flow.column(Array(height).fill(0)));
  flow.inputLoop(body.length, (select) => {
    const frame = new Map(params.map((key, i) => [key, select(columns[i])]));
    return traverse(flow, frame, stack, fold);
  });
  return true;
}
