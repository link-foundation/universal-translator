// Independent guard for the controlled recipes. A lookup loop can depend
// on a letter actually occurring in a table. Test every set of arguments
// before rendering SQL, without substituting the answers into the query.
function check(value) {
  if (!value) {
    throw new RangeError('Unsupported literal recipe');
  }
}

function compare(left, right) {
  const a = [...left];
  const b = [...right];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return Math.sign(a[i].codePointAt(0) - b[i].codePointAt(0));
    }
  }
  return Math.sign(a.length - b.length);
}

const binary = new Map([
  ['join', (a, b) => String(a) + String(b)],
  ['add', (a, b) => a + b],
  ['subtract', (a, b) => a - b],
  ['multiply', (a, b) => a * b],
  ['and', (a, b) => a && b],
  ['or', (a, b) => a || b],
  ['equal', (a, b) => a === b],
  ['not-equal', (a, b) => a !== b],
  ['greater', (a, b) => a > b],
  ['greater-or-equal', (a, b) => a >= b],
  ['less', (a, b) => a < b],
  ['less-or-equal', (a, b) => a <= b],
]);
const operations = new Map([
  ['scalar-compare', compare],
  ['scalar-length', (s) => [...s].length],
  ['scalar-at', (s, i) => [...s][i] ?? ''],
  [
    'scalar-slice',
    (s, i, end) => [...s].slice(Math.max(0, i), Math.max(0, end)).join(''),
  ],
]);

export function checkCalls(fn, calls) {
  const vars = new Map();
  let fuel = 600000;
  let units = 16000000;
  function operand([kind, value]) {
    if (kind === 'name') {
      return vars.get(value);
    }
    if (kind === 'number') {
      return Number(value);
    }
    if (kind === 'text') {
      return value;
    }
    if (kind === 'call') {
      const op = operations.get(value.callee[1]);
      check(op);
      return op(...value.arguments[1].map(read));
    }
    const op = binary.get(kind);
    check(op);
    return op(read(value.left), read(value.right));
  }
  function read(term) {
    check(--fuel >= 0);
    const value = operand(term);
    if (typeof value === 'string') {
      units -= value.length;
      check(value.length <= 16384 && units >= 0);
    } else {
      check(typeof value === 'boolean' || Number.isSafeInteger(value));
    }
    return value;
  }
  function visit(items) {
    for (let i = 0; i < items.length; i++) {
      check(--fuel >= 0);
      const item = items[i];
      if (item.kind === 'return-value') {
        read(item.value);
        return true;
      }
      if (item.kind === 'if') {
        const alt = items[i + 1]?.kind === 'else' ? items[++i].body : [];
        if (visit(read(item.condition) ? item.body : alt)) {
          return true;
        }
      } else if (item.kind === 'while') {
        while (read(item.condition)) {
          if (visit(item.body)) {
            return true;
          }
        }
      } else if (item.kind === 'for') {
        const last = read(item.last);
        for (let j = read(item.start); j <= last; j++) {
          vars.set(item.variable[1], j);
          if (visit(item.body)) {
            return true;
          }
        }
      } else {
        check(item.kind === 'assign' || item.kind === 'declare');
        vars.set(item.name[1], read(item.value));
      }
    }
    return false;
  }
  for (const args of calls) {
    vars.clear();
    args.forEach((arg, i) => vars.set(fn.parameters[1][i][1], read(arg)));
    check(visit(fn.body));
  }
}
