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
    if (node.callee?.[1] === 'scalar-at') {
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

// SQLite stores each scalar as a Unicode code point. Only lower comparisons
// with known single-scalar operands. Longer strings require lexicographic order.
export function scalarComparison(scalars, scope, args, operator, sub) {
  if (!['=', '<>', '<', '>', '<=', '>='].includes(operator)) {
    return;
  }
  let { left, right } = args;
  if (
    left[1]?.callee?.[1] === 'scalar-compare' &&
    right[0] === 'number' &&
    right[1] === '0'
  ) {
    [left, right] = left[1].arguments[1];
  } else if (left[0] !== 'text' && right[0] !== 'text') {
    return;
  }
  const scalar = (arg) => {
    if (arg[0] === 'text' && Array.from(arg[1]).length === 1) {
      return String(arg[1].codePointAt(0));
    }
    if (
      arg[1]?.callee?.[1] === 'scalar-at' ||
      (arg[0] === 'name' && scalars.has(scope.get(arg[1])))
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
