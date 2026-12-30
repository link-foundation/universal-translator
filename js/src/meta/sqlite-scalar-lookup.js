// Lower a pure first-match search to a vector indexed by the same scalar
// ranks as the caller. The query still evaluates the argument at the call
// site, including any guards or changes to the input cursor.
import { name, node, number, rewrite, walk } from './tree.js';

const isName = (v, key) => v?.kind === 'Name' && v.name === key;
const integer = (v) =>
  v?.kind === 'Number' &&
  v.type === 'integer' &&
  Number.isSafeInteger(v.value) &&
  !Object.is(v.value, -0);
const isNumber = (v, n) => integer(v) && v.value === n;
const range = (v, n) =>
  v?.kind === 'CountingLoop' &&
  !v.step &&
  isNumber(v.start, 0) &&
  isNumber(v.end, n);
function equality(test) {
  return test?.kind === 'Binary' &&
    test.operator === 'equal' &&
    isNumber(test.right, 0) &&
    test.left.kind === 'TextCompare'
    ? test.left.arguments
    : [];
}

function alphabetOf(leaf) {
  const [param] = leaf.parameters;
  const [table, loop, fallback] = leaf.body.statements;
  if (
    leaf.returnType !== 'integer' ||
    leaf.parameters.length !== 1 ||
    param.type !== 'text' ||
    leaf.body.statements.length !== 3 ||
    table.kind !== 'Declaration' ||
    table.mutable ||
    table.value.kind !== 'Text' ||
    table.value.value.length > 128 ||
    !range(loop, [...table.value.value].length) ||
    new Set([param.name, table.name, loop.variable]).size !== 3 ||
    fallback.kind !== 'Return' ||
    !integer(fallback.value)
  ) {
    return;
  }
  if (returnsPosition(loop, table, param)) {
    return { symbols: table.value.value, missing: fallback.value.value };
  }
}

function returnsPosition(loop, table, param) {
  const [guard] = loop.body.statements;
  if (
    loop.body.statements.length !== 1 ||
    guard.kind !== 'If' ||
    guard.otherwise ||
    guard.then.statements.length !== 1
  ) {
    return;
  }
  const [item, key] = equality(guard.condition);
  const [result] = guard.then.statements;
  return (
    item?.kind === 'TextItem' &&
    isName(item.arguments[0], table.name) &&
    isName(item.arguments[1], loop.variable) &&
    isName(key, param.name) &&
    result.kind === 'Return' &&
    isName(result.value, loop.variable)
  );
}

export function scalarSearch(root, leaf, check) {
  const table = alphabetOf(leaf);
  if (!table) {
    return;
  }
  let used = false;
  const body = rewrite(root.body, (v) => {
    if (v.kind !== 'Call') {
      return v;
    }
    check(v.callee === leaf.name && v.arguments.length === 1);
    used = true;
    return node('ScalarLookup', { ...table, key: v.arguments[0] });
  });
  check(used);
  return { ...root, body };
}

// A full-width pair of nonempty scalars never matches a short key. Rank
// zero represents an empty read, so encoding two ranks in base 100 also
// preserves that case. Require the literal's exact stride and loop bounds.
function pairMatch(loop, uses) {
  const [guard] = loop.body.statements;
  if (!guard || guard.kind !== 'If') {
    return;
  }
  const [slice, key] = equality(guard.condition);
  if (
    slice?.kind !== 'TextSlice' ||
    key?.kind !== 'Name' ||
    uses.get(key.name) !== 1
  ) {
    return;
  }
  const [literal, start, end] = slice.arguments;
  const stride = (v) =>
    v.kind === 'Binary' &&
    v.operator === 'multiply' &&
    isNumber(v.left, 2) &&
    isName(v.right, loop.variable);
  if (
    literal.kind !== 'Text' ||
    !range(loop, [...literal.value].length / 2) ||
    !stride(start) ||
    end.kind !== 'Binary' ||
    end.operator !== 'add' ||
    !stride(end.left) ||
    !isNumber(end.right, 2)
  ) {
    return;
  }
  const parts = [
    start,
    node('Binary', { operator: 'add', left: start, right: number(1) }),
  ].map((index) => node('TextItem', { arguments: [literal, index] }));
  return {
    key: key.name,
    condition: node('Binary', {
      operator: 'equal',
      left: node('ScalarPair', { parts }),
      right: name(key.name),
    }),
  };
}

export function scalarPairs(body) {
  const pairs = new Set();
  const uses = new Map();
  const written = new Set();
  walk(body, (v) => {
    if (v.kind === 'Assignment' || v.kind === 'AssignmentExpression') {
      written.add(v.name);
    }
    if (v.kind === 'Name') {
      uses.set(v.name, (uses.get(v.name) ?? 0) + 1);
    }
    if (
      v.kind === 'Declaration' &&
      !v.mutable &&
      v.value.kind === 'Interpolation' &&
      v.value.parts.length === 2 &&
      v.value.parts.every((p) => p.kind === 'TextItem')
    ) {
      pairs.add(v.name);
    }
  });
  if (!pairs.size) {
    return body;
  }
  const matched = new Set();
  const transformed = rewrite(body, (v) => {
    if (v.kind !== 'CountingLoop') {
      return v;
    }
    const match = pairMatch(v, uses);
    if (
      !match ||
      !pairs.has(match.key) ||
      written.has(match.key) ||
      written.has(v.variable)
    ) {
      return v;
    }
    matched.add(match.key);
    const [first, ...rest] = v.body.statements;
    return {
      ...v,
      body: {
        ...v.body,
        statements: [{ ...first, condition: match.condition }, ...rest],
      },
    };
  });
  if (!matched.size) {
    return body;
  }
  return rewrite(transformed, (v) =>
    v.kind === 'Declaration' &&
    matched.has(v.name) &&
    v.value.kind === 'Interpolation'
      ? {
          ...v,
          type: 'integer',
          value: node('ScalarPair', { parts: v.value.parts }),
        }
      : v
  );
}
