// A predicate used directly as the test of one branch has no externally
// visible boolean representation. Keep early returns inside their guards.
import { block, name, node, number, rewrite, walk } from './tree.js';

const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const literal = (n) =>
  n?.kind === 'Number' &&
  n.type !== 'real' &&
  Number.isSafeInteger(n.value) &&
  !Object.is(n.value, -0);
const binding = (n, key) => n?.kind === 'Name' && n.name === key;
function predicate(fn) {
  const numeric = rewrite(fn.body, (part) => {
    if (part.kind === 'Return' && part.value?.kind === 'Boolean') {
      return node('Return', { value: number(Number(part.value.value)) });
    }
    return part;
  });
  const statements = numeric.statements;
  const result = statements.at(-1)?.value;
  if (result?.kind === 'Binary') {
    const test = node('If', {
      condition: result,
      then: block([node('Return', { value: number(1) })]),
    });
    statements.splice(-1, 1, test, node('Return', { value: number(0) }));
  }
  return { ...fn, body: numeric };
}

// f(x) = x OP f(x-1) is evaluated bottom up, in the same arithmetic
// order as unwinding the call stack. Bound the original stack as well.
function counted(main) {
  const [loop] = main.statements;
  return (
    main.statements.length === 1 &&
    loop.kind === 'CountingLoop' &&
    !loop.step &&
    literal(loop.start) &&
    literal(loop.end) &&
    loop.start.value >= 0 &&
    loop.end.value <= 512 &&
    loop.body.statements.length === 1 &&
    loop.body.statements[0].kind === 'Print'
  );
}
function validBase(base, key) {
  const test = base?.condition;
  const initial = base?.then?.statements;
  return (
    base.kind === 'If' &&
    !base.otherwise &&
    test?.kind === 'Binary' &&
    test.operator === 'lessOrEqual' &&
    binding(test.left, key) &&
    literal(test.right) &&
    test.right.value >= 0 &&
    initial?.length === 1 &&
    initial[0].kind === 'Return' &&
    literal(initial[0].value)
  );
}
function validStep(result, fn, key) {
  if (
    result?.kind !== 'Binary' ||
    !['multiply', 'add', 'subtract'].includes(result.operator) ||
    !binding(result.left, key)
  ) {
    return false;
  }
  const call = result.right;
  if (
    call.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== 1
  ) {
    return false;
  }
  const [arg] = call.arguments;
  return (
    arg.kind === 'Binary' &&
    arg.operator === 'subtract' &&
    binding(arg.left, key) &&
    literal(arg.right) &&
    arg.right.value === 1
  );
}
function fold(fn, main) {
  const [loop] = main.statements;
  const [parameter] = fn.parameters;
  const key = parameter?.name;
  if (
    fn.parameters.length !== 1 ||
    !key ||
    key === fn.name ||
    ['utcursor', 'utacc'].includes(key) ||
    !counted(main)
  ) {
    return;
  }
  const [base, recursive] = fn.body.statements;
  const test = base?.condition;
  const initial = base?.then?.statements;
  const result = recursive?.value;
  if (
    fn.body.statements.length !== 2 ||
    !validBase(base, key) ||
    !validStep(result, fn, key)
  ) {
    return;
  }
  let calls = 0;
  walk(loop.body, (part) => {
    if (
      part.kind === 'Call' &&
      part.callee === fn.name &&
      part.arguments.length === 1 &&
      binding(part.arguments[0], loop.variable)
    ) {
      calls++;
    }
  });
  if (calls !== 1) {
    return;
  }
  const declare = (name, value) =>
    node('Declaration', { name, value, type: 'integer', mutable: true });
  const set = (name, value) =>
    node('Assignment', { name, value, operator: '=' });
  return {
    ...fn,
    body: block([
      declare('utcursor', test.right),
      declare('utacc', initial[0].value),
      node('While', {
        condition: binary('less', name('utcursor'), name(key)),
        body: block([
          set('utcursor', binary('add', name('utcursor'), number(1))),
          set(
            'utacc',
            binary(result.operator, name('utcursor'), name('utacc'))
          ),
        ]),
      }),
      node('Return', { value: name('utacc') }),
    ]),
  };
}
export function rangeHelper(fn, main) {
  if (fn.returnType === 'boolean') {
    return predicate(fn);
  }
  return fold(fn, main) ?? fn;
}
