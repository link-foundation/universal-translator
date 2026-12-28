import { sliceEquality } from './recipe-sql-scalars.mjs';

function scalarLiterals(body, functions, helpers) {
  const literals = new Set();
  let reads = false;
  function visit(node) {
    if (!node || typeof node !== 'object') {
      return;
    }
    const fn = functions.get(node.callee?.[1]);
    if (fn && !helpers.has(fn)) {
      helpers.add(fn);
      visit(fn.body);
    }
    if (['scalar-at', 'scalar-slice'].includes(node.callee?.[1])) {
      reads = true;
      const [kind, text] = node.arguments[1][0];
      if (kind === 'text') {
        literals.add(text);
      }
    }
    Object.values(node).forEach(visit);
  }
  visit(body);
  return reads ? literals : undefined;
}

export function scalarTables(flow, body) {
  const helpers = new Set();
  const literals = scalarLiterals(body, flow.functions, helpers);
  return {
    literals,
    prepare() {
      // Nested calls share storage but start with fresh literal contents.
      flow.scalars = new Map();
      flow.helperArrays = new Map();
      for (const helper of helpers) {
        for (const item of helper.body) {
          if (item.kind !== 'declare' || item.value[0] !== 'array') {
            continue;
          }
          const values = item.value[1].elements[1];
          if (
            values.length &&
            values.every(([kind, n]) => kind === 'number' && /^-?\d+$/u.test(n))
          ) {
            const numbers = values.map(([, n]) => n);
            flow.helperArrays.set(item, {
              array: flow.column(numbers),
              values: numbers,
            });
          }
        }
      }
    },
  };
}

// Slices support equality by content. Ordering requires both operands to
// be single Unicode scalars so their integer code points suffice.
function scalarComparison(flow, scope, args, operator, sub) {
  if (!['=', '<>', '<', '>', '<=', '>='].includes(operator)) {
    return;
  }
  let { left, right } = args;
  const compare =
    left[1]?.callee?.[1] === 'scalar-compare' &&
    right[0] === 'number' &&
    right[1] === '0';
  if (compare) {
    [left, right] = left[1].arguments[1];
  }
  if (
    ['=', '<>'].includes(operator) &&
    [left, right].some((arg) => arg[1]?.callee?.[1] === 'scalar-slice')
  ) {
    return sliceEquality(flow, left, right, operator, sub);
  }
  if (!compare && left[0] !== 'text' && right[0] !== 'text') {
    return;
  }
  const scalar = (arg) => {
    const source = arg[0] === 'name' && scope.get(arg[1]);
    if (source?.alphabet && source.length === '1') {
      return flow.element(source, '0');
    }
    if (arg[0] === 'text' && Array.from(arg[1]).length === 1) {
      return String(arg[1].codePointAt(0));
    }
    if (
      arg[1]?.callee?.[1] === 'scalar-at' ||
      (arg[0] === 'name' && flow.scalars.has(scope.get(arg[1])))
    ) {
      return sub(arg);
    }
  };
  const x = scalar(left),
    y = scalar(right);
  if (x && y) {
    return `(${x} ${operator} ${y})`;
  }
}

// Recursive guards accept integers. Only allocate a presence flag for
// text that the recipe actually compares with the empty string.
function emptyTest(kind, a) {
  return (
    ['equal', 'not-equal'].includes(kind) &&
    a.left[0] === 'name' &&
    a.right[0] === 'text' &&
    a.right[1] === ''
  );
}

export function testedStrings(rows) {
  const names = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (emptyTest(node[0], node[1])) {
      names.add(node[1].left[1]);
    }
    Object.values(node).forEach(visit);
  }
  visit(rows);
  return names;
}

function textElements(flow, scope, array) {
  if (array[0] === 'name') {
    const source = scope.get(array[1]);
    return flow.words.get(source?.array ?? source);
  }
  if (
    array[0] === 'array' &&
    array[1].elements[1].every(([kind]) => kind === 'text')
  ) {
    return array[1].elements[1];
  }
}

// Arithmetic is numeric only when both operands are numeric. A zero
// divisor produces NULL in SQLite, which printf would render as ''.
function numericTerm([kind, args], scope, flow) {
  if (kind === 'number' || kind === 'length') {
    return true;
  }
  if (kind === 'name') {
    return flow.integers.has(scope.get(args));
  }
  if (kind === 'element') {
    return !textElements(flow, scope, args.array);
  }
  if (['integer-divide', 'remainder'].includes(kind)) {
    const [type, divisor] = args.right;
    return (
      type === 'number' &&
      Number.isSafeInteger(Number(divisor)) &&
      Number(divisor) !== 0 &&
      numericTerm(args.left, scope, flow)
    );
  }
  return (
    ['add', 'subtract', 'multiply'].includes(kind) &&
    numericTerm(args.left, scope, flow) &&
    numericTerm(args.right, scope, flow)
  );
}

// An integer contributes at least one digit, including for zero.
// Refuse a join of unknown strings, which could both be empty.
function nonemptyJoin([kind, a], scope, flow) {
  if (
    kind !== 'join' &&
    !(kind === 'add' && ['text', 'element'].includes(a.right[0]))
  ) {
    return false;
  }
  return [a.left, a.right].some(
    ([type, value]) =>
      (type === 'text' && value.length > 0) ||
      numericTerm([type, value], scope, flow) ||
      (type === 'element' &&
        textElements(flow, scope, value.array)?.every(
          ([, word]) => word.length
        )) ||
      (type === 'join' && nonemptyJoin([type, value], scope, flow))
  );
}

// A later write, including a conditional one, can invalidate the proof.
// Do not infer a new type at a conditional write.
export function trackAssignment(flow, key, value, scope) {
  if (flow.integers.has(key) && !numericTerm(value, scope, flow)) {
    flow.integers.delete(key);
  }
}

export function stringPresence(value, scope, flow) {
  if (value[0] === 'text') {
    return value[1] ? '1' : '0';
  }
  if (nonemptyJoin(value, scope, flow)) {
    return '1';
  }
  if (process.env.UT_SQL_TRACE) {
    console.error('Unproven SQL string assignment', JSON.stringify(value));
  }
}

export function textComparison(flow, scope, kind, args, operator, sub) {
  if (emptyTest(kind, args)) {
    const flag = flow.flags.get(sub(args.left));
    if (flag) {
      return `(${flag} ${operator} 0)`;
    }
  }
  if (
    flow.scalars &&
    ['equal', 'not-equal'].includes(kind) &&
    args.right[0] === 'name' &&
    args.left[1]?.callee?.[1] === 'scalar-at'
  ) {
    const right = sub(args.right);
    if (right.alphabet && right.length === '1') {
      return `(${sub(args.left)} ${operator} ${flow.element(right, '0')})`;
    }
  }
  if (flow.scalars) {
    return scalarComparison(flow, scope, args, operator, sub);
  }
}

export function trackBinding(flow, name, scope, value) {
  const key = scope.get(name);
  if (
    value[0] === 'join' ||
    (value[0] === 'element' && textElements(flow, scope, value[1].array))
  ) {
    flow.strings.add(key);
    return;
  }
  if (numericTerm(value, scope, flow)) {
    flow.integers.add(key);
  }
  if (value[0] === 'text') {
    flow.strings.add(key);
    if (flow.tested.has(name)) {
      flow.flags.set(key, flow.bind(value[1] ? '1' : '0'));
    }
  }
}
