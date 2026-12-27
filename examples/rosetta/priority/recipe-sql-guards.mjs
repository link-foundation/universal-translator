// SQLite can evaluate both operands of a boolean expression. Preserve the
// source's short-circuit order before an indexed read by using separate rows.
function indexed(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }
  return (
    value[0] === 'element' ||
    ['scalar-at', 'scalar-slice'].includes(value.callee?.[1]) ||
    Object.values(value).some(indexed)
  );
}

function guarded([kind, args]) {
  return (
    ['and', 'or'].includes(kind) && (indexed(args.right) || guarded(args.left))
  );
}

function test(flow, condition, term) {
  const [kind, args] = condition;
  if (!guarded(condition)) {
    const expression = term(condition);
    return ['name', 'not', 'call'].includes(kind)
      ? `(${expression} <> 0)`
      : expression;
  }
  const and = kind === 'and';
  const key = flow.bind('0');
  const left = flow.emit({ test: test(flow, args.left, term) });
  if (!and) {
    flow.emit({ key, value: '1' });
    const jump = flow.emit({});
    left.next = flow.steps.length;
    const right = flow.emit({ test: test(flow, args.right, term) });
    flow.emit({ key, value: '1' });
    right.next = flow.steps.length;
    jump.next = flow.steps.length;
  } else {
    const right = flow.emit({ test: test(flow, args.right, term) });
    flow.emit({ key, value: '1' });
    left.next = right.next = flow.steps.length;
  }
  return `(${key} = 1)`;
}

export function branchTest(flow, item, term) {
  return test(flow, item.condition, term);
}

// Recompute a guarded right operand on each iteration. A failed test
// exits the loop before the original body can observe a missing element.
export function splitLoop(item) {
  if (item.kind !== 'while' || !guarded(item.condition)) {
    return item;
  }
  return {
    ...item,
    condition: ['equal', { left: ['number', '1'], right: ['number', '1'] }],
    body: [
      { kind: 'if', condition: item.condition, body: item.body },
      { kind: 'else', body: [{ kind: 'break-loop' }] },
    ],
  };
}

// A program may report the same predicate over a list of inputs. Keep
// the conditional at the output boundary so nonzero integers still mean true.
export function predicateCalls(body) {
  const printed = (arm, n) =>
    arm?.body.length === 1 &&
    arm.body[0].kind === 'print-line' &&
    arm.body[0].value[0] === 'number' &&
    arm.body[0].value[1] === n;
  const calls = [];
  for (let i = 0; i < body.length; i += 2) {
    const yes = body[i];
    const no = body[i + 1];
    if (
      yes.kind !== 'if' ||
      yes.condition[0] !== 'call' ||
      no?.kind !== 'else' ||
      !printed(yes, '1') ||
      !printed(no, '0')
    ) {
      return;
    }
    calls.push({ kind: 'print-line', value: yes.condition });
  }
  return calls.length ? calls : undefined;
}
