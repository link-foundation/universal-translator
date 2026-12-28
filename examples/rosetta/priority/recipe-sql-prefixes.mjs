// Resume a counted recurrence between increasing requests. Neither the
// recurrence nor its initial scalar may depend on the requested length.
const named = (term, key) => term?.[0] === 'name' && term[1] === key;
const integer = (term) =>
  term?.[0] === 'number' &&
  /^-?\d+$/u.test(term[1]) &&
  Number.isSafeInteger(+term[1]);
const one = (term) => integer(term) && term[1] === '1';
const binary = (op, left, right) => [op, { left, right }];

function checkedBody(loop, array, state, limit) {
  const counter = loop.variable[1];
  const names = new Set([state, counter]);
  const scalar = (term) =>
    integer(term) || (term[0] === 'name' && names.has(term[1]));
  // For 0 <= j < n the quotient is zero. A larger index escapes even
  // the shared allocation, so the ordinary SQL flow validator rejects
  // it. A negative index stays negative or fails integer validation.
  function position(index) {
    const quotient = binary('integer-divide', index, ['name', limit]);
    return binary(
      'add',
      index,
      binary('multiply', quotient, ['number', '1024'])
    );
  }
  function expression(term) {
    const [kind, args] = term;
    if (scalar(term)) {
      return term;
    }
    if (kind === 'element' && named(args.array, array) && scalar(args.index)) {
      return [kind, { ...args, index: position(args.index) }];
    }
    if (
      [
        'add',
        'subtract',
        'multiply',
        'modulo',
        'equal',
        'not-equal',
        'greater',
        'less',
      ].includes(kind)
    ) {
      const left = expression(args.left);
      const right = expression(args.right);
      if (left && right) {
        return binary(kind, left, right);
      }
    }
  }
  function writable(kind, name, nested) {
    if (name[0] !== 'name') {
      return false;
    }
    if (kind === 'assign') {
      return names.has(name[1]) && !named(name, counter);
    }
    if (
      kind !== 'declare' ||
      nested ||
      [array, limit].includes(name[1]) ||
      names.has(name[1])
    ) {
      return false;
    }
    names.add(name[1]);
    return true;
  }
  function block(items, nested = false) {
    const result = [];
    for (const item of items) {
      const { kind, name, body } = item;
      if (['if', 'else'].includes(kind)) {
        const condition =
          kind === 'if' ? expression(item.condition) : undefined;
        const branch = block(body, true);
        if (!branch || (kind === 'if' && !condition)) {
          return;
        }
        result.push({ ...item, condition, body: branch });
        continue;
      }
      if (body.length || !['declare', 'assign', 'set-element'].includes(kind)) {
        return;
      }
      const value = expression(item.value);
      if (!value) {
        return;
      }
      if (kind === 'set-element' && named(name, array) && scalar(item.index)) {
        result.push({ ...item, index: position(item.index), value });
        continue;
      }
      if (!writable(kind, name, nested)) {
        return;
      }
      result.push({ ...item, value });
    }
    return result;
  }
  return block(loop.body);
}

function recurrence(scratch, initial, loop, result, limit, state) {
  const [kind, allocation] = scratch.value;
  return (
    kind === 'new-array' &&
    named(allocation.length, limit) &&
    integer(allocation.fill) &&
    allocation.fill[1] === '0' &&
    integer(initial.value) &&
    named(result.value, state) &&
    !loop.step &&
    !loop.end &&
    one(loop.start) &&
    loop.last?.[0] === 'subtract' &&
    named(loop.last[1].left, limit) &&
    one(loop.last[1].right)
  );
}

function requestedSizes(body) {
  const sizes = [];
  for (const { value } of body) {
    const [arg] = value[1].arguments[1];
    if (!integer(arg) || +arg[1] <= (sizes.at(-1) ?? 0) || +arg[1] > 1024) {
      return;
    }
    sizes.push(+arg[1]);
  }
  return sizes;
}

export function prefixCalls(flow, body) {
  const fn = flow.batchFunction(body, 32);
  if (
    !fn ||
    body.length < 2 ||
    fn.parameters[1].length !== 1 ||
    fn.body.map(({ kind }) => kind).join(' ') !==
      'declare declare for return-value'
  ) {
    return false;
  }
  const [scratch, initial, loop, result] = fn.body;
  const [parameter] = fn.parameters[1];
  const keys = [parameter, scratch.name, initial.name, loop.variable];
  const [limit, array, state, counter] = keys.map((term) => term[1]);
  if (
    keys.some(([type]) => type !== 'name') ||
    new Set([limit, array, state, counter]).size !== 4 ||
    !recurrence(scratch, initial, loop, result, limit, state)
  ) {
    return false;
  }
  const sizes = requestedSizes(body);
  if (!sizes) {
    return false;
  }
  const steps = checkedBody(loop, array, state, limit);
  if (!steps) {
    return false;
  }
  const inputs = flow.column(sizes);
  const scope = new Map([[limit, String(sizes.at(-1))]]);
  flow.block([scratch, initial], scope);
  const cursor = flow.bind('1');
  scope.set(counter, cursor);
  flow.inputLoop(sizes.length, (select) => {
    const end = select(inputs);
    scope.set(limit, end);
    const start = flow.steps.length;
    const branch = flow.emit({ test: `(${cursor} < ${end})` });
    flow.block(steps, scope);
    flow.emit({ key: cursor, value: `(${cursor} + 1)` });
    flow.emit({ next: start });
    branch.next = flow.steps.length;
    return scope.get(state);
  });
  return true;
}
