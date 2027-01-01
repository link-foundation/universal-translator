import { guardedDivisor, wordPair } from './recipe-sql-guards.mjs';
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
  if (
    !compare &&
    left[0] !== 'text' &&
    right[0] !== 'text' &&
    ![left, right].some(
      ([kind, name]) => kind === 'name' && scope.get(name)?.alphabet
    )
  ) {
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
// text the recipe compares with an empty string or its initial prefix.
function literalTest(kind, a) {
  return (
    ['equal', 'not-equal'].includes(kind) &&
    a.left[0] === 'name' &&
    a.right[0] === 'text'
  );
}

export function testedStrings(rows) {
  const names = new Map();
  const measured = new Set();
  const dictionaries = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (node.callee?.[1] === 'scalar-length') {
      const [kind, name] = node.arguments[1][0];
      if (kind === 'name') {
        measured.add(name);
      }
    }
    if (['equal', 'not-equal'].includes(node[0])) {
      const pair = wordPair(node[1]);
      if (pair) {
        dictionaries.add(pair.table);
      }
    }
    if (literalTest(node[0], node[1])) {
      const { left, right } = node[1];
      if (!names.has(left[1])) {
        names.set(left[1], new Set());
      }
      names.get(left[1]).add(right[1]);
    }
    Object.values(node).forEach(visit);
  }
  visit(rows);
  return { names, measured, dictionaries };
}

export function textElements(flow, scope, array) {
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

function nonzeroDivisor([type, divisor], scope) {
  return type === 'name'
    ? guardedDivisor(scope, divisor)
    : type === 'number' &&
        Number.isSafeInteger(Number(divisor)) &&
        Number(divisor) !== 0;
}

// Arithmetic is numeric only when both operands are numeric. A zero
// divisor produces NULL in SQLite, which printf would render as ''.
function numericTerm([kind, args], scope, flow) {
  if (
    kind === 'number' ||
    kind === 'length' ||
    (kind === 'call' && args.callee?.[1] === 'scalar-length')
  ) {
    return true;
  }
  if (kind === 'name') {
    return flow.integers.has(scope.get(args));
  }
  if (kind === 'element') {
    return !textElements(flow, scope, args.array);
  }
  if (['integer-divide', 'remainder'].includes(kind)) {
    return (
      nonzeroDivisor(args.right, scope) && numericTerm(args.left, scope, flow)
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
    !(
      kind === 'add' &&
      (['text', 'element'].includes(a.right[0]) ||
        flow.textChain([kind, a], scope))
    )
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
      (['add', 'join'].includes(type) &&
        nonemptyJoin([type, value], scope, flow))
  );
}

// A later write, including a conditional one, can invalidate the proof.
// Do not infer a new type at a conditional write.
export function trackAssignment(flow, key, value, scope) {
  if (flow.integers.has(key) && !numericTerm(value, scope, flow)) {
    flow.integers.delete(key);
  }
}

function literalState(text, prefix, marker) {
  if (text === prefix) {
    return '0';
  }
  return text === marker ? '2' : '1';
}

export function stringPresence(value, scope, flow, key) {
  const { prefix, marker } = flow.flags.get(key);
  if (marker) {
    return value[0] === 'text'
      ? literalState(value[1], prefix, marker)
      : undefined;
  }
  if (prefix) {
    // A nonempty suffix cannot restore a string to its initial prefix.
    // Other replacements could be shorter and later grow back to it.
    if (value[0] === 'text' && value[1] === prefix) {
      return '0';
    }
    const [kind, a] = value;
    if (
      ['add', 'join'].includes(kind) &&
      a.left[0] === 'name' &&
      scope.get(a.left[1]) === key &&
      nonemptyJoin(value, scope, flow)
    ) {
      return '1';
    }
    return;
  }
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

// Integer guards cannot compare raw text cells. Assign the same ID to
// equal immutable words in both arrays and compare IDs at dynamic indices.
function wordEquality(flow, scope, { left, right }, operator, sub) {
  if (!['=', '<>'].includes(operator)) {
    return;
  }
  const operands = [left, right];
  const lists = operands.map(([kind, arg]) => {
    if (kind === 'name') {
      const key = scope.get(arg);
      return key?.keys && { words: key.keys, cursor: key.cursor };
    }
    if (kind === 'element' && arg.array[0] === 'name') {
      const table = scope.get(arg.array[1]);
      return table?.words ? table : { words: flow.immutableWords.get(table) };
    }
  });
  if (!lists.every((list) => list?.words)) {
    return;
  }
  const ids = new Map();
  const [a, b] = lists.map((list, i) => {
    const codes = list.words.map(([, word]) => {
      if (!ids.has(word)) {
        ids.set(word, ids.size);
      }
      return ids.get(word);
    });
    const index = list.cursor ?? sub(operands[i][1].index);
    return flow.element(
      { array: flow.column(codes), offset: list.offset },
      index
    );
  });
  return `(${a} ${operator} ${b})`;
}

function literalComparison(flow, kind, args, operator, sub) {
  if (literalTest(kind, args)) {
    const key = sub(args.left);
    // An unselected scalar sorts before Unicode and lies outside every
    // projection interval, so appending it contributes no character.
    if (args.right[1] === '' && flow.characters?.keys.has(key)) {
      return `(${key} ${operator} -1)`;
    }
    const flag = flow.flags.get(key);
    if (flag?.prefix === args.right[1]) {
      return `(${flag.key} ${operator} 0)`;
    }
    if (flag?.marker === args.right[1]) {
      return `(${flag.key} ${operator} 2)`;
    }
  }
}

export function textComparison(flow, scope, kind, args, operator, sub) {
  const comparison = literalComparison(flow, kind, args, operator, sub);
  if (comparison) {
    return comparison;
  }
  if (flow.scalars && ['equal', 'not-equal'].includes(kind)) {
    if (args.right[0] === 'name' && args.left[1]?.callee?.[1] === 'scalar-at') {
      const right = sub(args.right);
      if (right.alphabet && right.length === '1') {
        return `(${sub(args.left)} ${operator} ${flow.element(right, '0')})`;
      }
    }
    const pair = wordPair(args);
    if (
      pair &&
      scope.get(pair.name)?.alphabet &&
      textElements(flow, scope, ['name', pair.table])
    ) {
      return sliceEquality(flow, args.left, args.right, operator, sub);
    }
  }
  return flow.scalars
    ? scalarComparison(flow, scope, args, operator, sub)
    : wordEquality(flow, scope, args, operator, sub);
}

export function literalScalarPair({ left, right }) {
  return [left, right].every(
    ([kind, arg]) =>
      kind === 'call' &&
      arg.callee?.[1] === 'scalar-at' &&
      arg.arguments[1][0][0] === 'text'
  );
}

export function trackBinding(flow, name, scope, value) {
  const key = scope.get(name);
  if (
    value[0] === 'join' ||
    (value[0] === 'add' && literalScalarPair(value[1])) ||
    (value[0] === 'name' && flow.strings.has(scope.get(value[1]))) ||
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
    if (flow.tested.measured.has(name)) {
      flow.lengths.set(key, flow.bind(String(Array.from(value[1]).length)));
    }
    const tests = flow.tested.names.get(name);
    if (tests?.has('') || tests?.has(value[1])) {
      trackTextTests(flow, key, tests, value[1]);
    }
  }
}

function trackTextTests(flow, key, tests, initial) {
  const prefix = tests.has('') ? '' : initial;
  const other = tests.size === 2 && !prefix && [...tests].find(Boolean);
  const marker = other && Array.from(other).length === 1 ? other : undefined;
  flow.flags.set(key, {
    key: flow.bind(literalState(initial, prefix, marker)),
    prefix,
    marker,
  });
}
