export function modifiesTable(items = [], key) {
  return items.some(
    (row) => row.name?.[1] === key || modifiesTable(row.body, key)
  );
}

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

// A proof belongs only to the true arm. Record the binding as well as
// its name so it cannot authorize a shadowed name or a sibling block.
const positiveDivisors = new WeakMap();

export function guardedDivisor(scope, name) {
  const proof = positiveDivisors.get(scope);
  return proof?.name === name && proof.key === scope.get(name);
}

export function branchTest(flow, item, term, local) {
  if (local && item.kind === 'if') {
    let [kind, args] = item.condition;
    while (kind === 'and') {
      [kind, args] = args.left;
    }
    if (
      kind === 'greater' &&
      args.left[0] === 'name' &&
      args.right[0] === 'number' &&
      args.right[1] === '0'
    ) {
      const name = args.left[1];
      const key = local.get(name);
      if (flow.integers.has(key) && !modifiesTable(item.body, name)) {
        positiveDivisors.set(local, { name, key });
      }
    }
  }
  return test(flow, item.condition, term);
}

// A branch without an else or direct return can short-circuit as nested
// tests, avoiding a temporary truth value for every indexed conjunction.
export function nestedTest(item, dense, following) {
  if (!dense || following?.kind === 'else') {
    return item;
  }
  if (
    item.kind !== 'if' ||
    item.condition[0] !== 'and' ||
    !guarded(item.condition) ||
    item.body.some((row) => row.kind === 'return-value')
  ) {
    return item;
  }
  const { left, right } = item.condition[1];
  return nestedTest(
    {
      ...item,
      condition: left,
      body: [{ ...item, condition: right }],
    },
    true
  );
}

// A saved text view may be compared with successive entries of a dictionary.
export function wordPair({ left, right }) {
  const [entry, view] = left[0] === 'element' ? [left, right] : [right, left];
  if (
    entry[0] === 'element' &&
    entry[1].array[0] === 'name' &&
    view[0] === 'name'
  ) {
    return { table: entry[1].array[1], name: view[1] };
  }
}

// Loading a word's bounds or comparing two slices emits steps of its own.
// A loop must repeat those steps before testing the next iteration.
function staged(term, scope) {
  if (!term || typeof term !== 'object') {
    return false;
  }
  if (
    ['equal', 'not-equal'].includes(term[0]) &&
    scope.get(wordPair(term[1])?.name)?.alphabet
  ) {
    return true;
  }
  const op = term.callee?.[1];
  return (
    op === 'scalar-slice' ||
    (['scalar-at', 'scalar-length'].includes(op) &&
      term.arguments[1][0][0] === 'element') ||
    Object.values(term).some((child) => staged(child, scope))
  );
}

// Recompute a guarded right operand on each iteration. A failed test
// exits the loop before the original body can observe a missing element.
export function splitLoop(item, compact, scope) {
  if (
    item.kind !== 'while' ||
    (!guarded(item.condition) && !staged(item.condition, scope))
  ) {
    return item;
  }
  // The first conjunct needs no flag if it can guard the whole loop.
  // A false right operand must still break, even if the body is empty.
  const split =
    compact &&
    item.condition[0] === 'and' &&
    !guarded(item.condition[1].left) &&
    !staged(item.condition[1].left, scope);
  const condition = split ? item.condition[1].right : item.condition;
  return {
    ...item,
    condition: split
      ? item.condition[1].left
      : ['equal', { left: ['number', '1'], right: ['number', '1'] }],
    body: [
      { kind: 'if', condition, body: item.body },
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

// Recognize predicates that compare their sole parameter to the empty
// string, possibly through a local constant. Keep the actual comparison
// in SQL so alternating predicates can share the same input vector.
function emptyOperand(body, right, parameter) {
  const empty = ([type, text]) => type === 'text' && text === '';
  if (body.length === 1) {
    return empty(right);
  }
  const local = body[0];
  return (
    body.length === 2 &&
    local.kind === 'declare' &&
    empty(local.value) &&
    right[0] === 'name' &&
    right[1] === local.name[1] &&
    right[1] !== parameter
  );
}

export function emptyTest(functions, { value: [, call] }) {
  const fn = functions.get(call.callee[1]);
  const params = fn?.parameters?.[1];
  const [input] = call.arguments[1];
  if (
    params?.length !== 1 ||
    call.arguments[1].length !== 1 ||
    input[0] !== 'text'
  ) {
    return;
  }
  const ret = fn.body.at(-1);
  if (ret?.kind !== 'return-value') {
    return;
  }
  const [kind, { left, right }] = ret.value;
  if (
    !['equal', 'not-equal'].includes(kind) ||
    left[0] !== 'name' ||
    left[1] !== params[0][1]
  ) {
    return;
  }
  if (emptyOperand(fn.body, right, left[1])) {
    return { text: input[1], operator: kind === 'equal' ? '=' : '<>' };
  }
}
