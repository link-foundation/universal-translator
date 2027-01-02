// Independent guard for the controlled recipes. A lookup loop can depend
// on a letter actually occurring in a table. Test every set of arguments
// before rendering SQL, without substituting the answers into the query.
function check(value) {
  if (!value) {
    throw new RangeError('Unsupported literal recipe');
  }
}

const integer = (n) => ['number', String(n)];

// SQLite's AND can evaluate both operands. Branch before reading a
// guarded element, including the final test after a reverse traversal.
function splitGuard({ condition }, body) {
  const { left, right } = condition[1];
  const name = ['name', Symbol('active')];
  const active = ['equal', { left: name, right: integer(1) }];
  const stop = { kind: 'assign', name, value: integer(0), body: [] };
  return [
    { kind: 'declare', name, value: integer(1), body: [] },
    {
      kind: 'while',
      condition: ['and', { left: active, right: left }],
      body: [
        { kind: 'if', condition: right, body },
        { kind: 'else', body: [stop] },
      ],
    },
  ];
}

function readsElement([kind, value], depth = 0) {
  check(depth < 64);
  const read = (child) => child && readsElement(child, depth + 1);
  if (kind === 'call') {
    return value.arguments[1].some(read);
  }
  return (
    kind === 'element' ||
    read(value.left) ||
    read(value.right) ||
    read(value.operand)
  );
}

function guardedRead({ kind, condition }) {
  return (
    kind === 'while' &&
    condition[0] === 'and' &&
    readsElement(condition[1].right)
  );
}

// Collect writes throughout the helper, including nested assignments.
// Inlining immutable text tables saves one column per table in wide helpers.
export function literalBody(fn, stream) {
  const writes = new Map();
  let columns = fn.parameters[1].length;
  function lower(items, depth) {
    check(depth < 15);
    const result = [];
    for (const item of items) {
      const id = (item.name ?? item.variable)?.[1];
      if (id) {
        writes.set(id, (writes.get(id) ?? 0) + 1);
      }
      if (item.kind === 'declare' || item.variable) {
        columns++;
      }
      const body = item.body.length ? lower(item.body, depth + 1) : [];
      if (guardedRead(item)) {
        columns++;
        result.push(...splitGuard(item, body));
      } else {
        result.push({ ...item, body });
      }
    }
    return result;
  }
  const result = lower(fn.body, 0);
  if (columns > 24) {
    stream.constants = new Set(
      result.filter(
        (item) =>
          item.kind === 'declare' &&
          item.value[0] === 'text' &&
          writes.get(item.name[1]) === 1
      )
    );
  }
  return result;
}

export function localValue(key) {
  if (key?.constant) {
    return key.constant;
  }
  if (key?.flag) {
    return ['b', `(${key.flag} = 1)`];
  }
  if (typeof key === 'number') {
    return ['i', String(key)];
  }
  check(typeof key === 'string');
  return [key[0], key];
}

export function localBinding(stream, item, scope) {
  if (stream.constants?.has(item)) {
    const id = item.name[1];
    check(!scope.has(id));
    scope.set(id, { constant: stream.literal(item.value[1]) });
    return true;
  }
  // Store boolean locals as 0 or 1 but preserve their type on reads.
  if (item.value?.[0] === 'bool') {
    const id = item.name[1];
    check(typeof item.value[1] === 'boolean');
    if (item.kind === 'declare') {
      check(!scope.has(id));
      scope.set(id, { flag: stream.column('i') });
    } else {
      check(item.kind === 'assign');
    }
    const key = scope.get(id)?.flag;
    check(key);
    stream.emit({ key, value: item.value[1] ? '1' : '0' });
    return true;
  }
  return localArray(stream, item, scope);
}

// The length is a local integer. Each concrete call is checked below
// before the recursive SQL is made available as an independent fixture.
function localArray(stream, item, scope) {
  if (item.kind === 'declare' && item.value[0] === 'new-array') {
    const { length, fill } = item.value[1];
    const [type, size] = stream.term(length, scope);
    check(
      length[0] === 'name' &&
        type === 'i' &&
        fill[0] === 'number' &&
        fill[1] === '0'
    );
    const key = stream.bind(scope, item.name, 'a');
    stream.emit({
      key,
      value: `printf('[%s]', rtrim(replace(hex(zeroblob(${size})), '00', '0,'), ','))`,
    });
    return true;
  }
  if (
    item.kind !== 'set-element' ||
    typeof scope.get(item.name[1]) !== 'string'
  ) {
    return false;
  }
  const [type, key] = stream.term(item.name, scope);
  const [position, index] = stream.term(item.index, scope);
  const [result, value] = stream.term(item.value, scope);
  check(type === 'a' && position === 'i' && result === 'i');
  stream.emit({
    key,
    value: `json_set(${key}, printf('$[%d]', ${index}), ${value})`,
  });
  return true;
}

export function division(kind, a, sub, stream) {
  check(stream.closed || stream.interactive || stream.fileLines);
  const [type, left] = sub(a.left);
  const [rightType, right] = sub(a.right);
  check(
    type === 'i' &&
      rightType === 'i' &&
      (stream.closed || /^[1-9]\d*$/u.test(right))
  );
  return ['i', `ut_${kind.replace('-', '_')}(${left}, ${right})`];
}

export function localElement(stream, { array, index }, scope, sub) {
  if (!stream.closed || typeof scope.get(array[1]) !== 'string') {
    return ['i', stream.element(array, index, scope)];
  }
  const [type, key] = sub(array);
  const [position, offset] = sub(index);
  check(type === 'a' && position === 'i');
  return ['i', `json_extract(${key}, printf('$[%d]', ${offset}))`];
}

function quotient(a, b) {
  check(b > 0);
  return a / b;
}

export function compare(left, right) {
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
  ['remainder', (a, b) => a % b],
  ['floor-divide', (a, b) => Math.floor(quotient(a, b))],
  ['integer-divide', (a, b) => Math.trunc(quotient(a, b))],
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
    if (kind === 'text' || kind === 'bool') {
      return value;
    }
    if (kind === 'element') {
      return vars.get(value.array[1])[read(value.index)];
    }
    if (kind === 'negate') {
      return -read(value.operand);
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
  function assign(item) {
    if (item.kind === 'declare' && item.value[0] === 'new-array') {
      const size = read(item.value[1].length);
      check(size >= 0 && size <= 64);
      vars.set(item.name[1], Array(size).fill(0));
    } else if (item.kind === 'set-element') {
      const array = vars.get(item.name[1]);
      const index = read(item.index);
      check(Array.isArray(array) && index >= 0 && index < array.length);
      array[index] = read(item.value);
    } else {
      check(item.kind === 'assign' || item.kind === 'declare');
      vars.set(item.name[1], read(item.value));
    }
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
        assign(item);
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
