import { defaultFill } from './typed-arrays.mjs';
// C++, Pascal and Nim need declarations for functions called before their definitions.
export function scanBindings(rows, functions) {
  const names = new Set();
  const calls = new Set();
  const prototypes = [];
  const writes = new Set();
  let argumentsUsed = false;
  function scan([kind, data]) {
    if (kind === 'name') {
      names.add(data);
    } else if (kind === 'call' || kind === 'call-without-arguments') {
      calls.add(data.callee[1]);
    } else if (kind === 'process-arguments') {
      argumentsUsed = true;
    }
    if (data && typeof data === 'object') {
      Object.values(data).forEach(scan);
    }
  }
  for (const [, key, args] of rows) {
    if (functions.has(key) && calls.has(args.name[1])) {
      prototypes.push(args);
    }
    if (key === 'set-element') {
      writes.add(args.name[1]);
    }
    Object.values(args).forEach(scan);
  }

  return { names, prototypes, writes, argumentsUsed };
}

// Integer arithmetic over existing sizes can be evaluated before the
// call without moving a nested function call or a random draw.
export function arithmetic([kind, data]) {
  return (
    kind === 'number' ||
    kind === 'name' ||
    (['add', 'subtract', 'multiply'].includes(kind) &&
      arithmetic(data.left) &&
      arithmetic(data.right))
  );
}

// C++ and Pascal use named variables to set the length of an array.
// Only lift pure initializers so evaluation order is preserved.
export function nameTemporaries(rows, functions, bindLiteral = () => false) {
  const { names, prototypes, writes, argumentsUsed } = scanBindings(
    rows,
    functions
  );
  let index = 0;
  const statements = rows.flatMap(([depth, key, args]) => {
    const before = [];
    function visit(term) {
      const [kind, data] = term;
      if (kind === 'new-array') {
        if (!arithmetic(data.length) || !defaultFill(data)) {
          throw new Error('Expected a pure zero-filled vector');
        }
      }
      if (kind === 'new-array' || bindLiteral(kind, data)) {
        while (names.has(`pos${index}`)) {
          index++;
        }
        const name = ['name', `pos${index++}`];
        before.push([depth, 'declare', { name, value: term }]);
        return name;
      }
      if (Array.isArray(data)) {
        return [kind, data.map(visit)];
      }
      return data && typeof data === 'object' ? [kind, fields(data)] : term;
    }
    function fields(obj) {
      return Object.fromEntries(
        Object.entries(obj).map(([name, value]) => [name, visit(value)])
      );
    }
    const data =
      key === 'declare' &&
      (args.value[0] === 'new-array' || bindLiteral(...args.value))
        ? args
        : fields(args);
    return [...before, [depth, key, data]];
  });
  return { statements, prototypes, writes, argumentsUsed };
}
