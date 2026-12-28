import { collectionOperations } from '../../meta/collections.js';
import { inheritOrigin } from '../../translation/source-origins.js';
import { name, node, rewrite, walk } from '../../meta/tree.js';

// A method that calls a mutating method needs the same writable receiver.
// Compute this transitively so a read-only call can borrow a temporary.
function writableArguments(call, routines) {
  if (call.kind === 'Call') {
    return routines.get(call.callee) ?? [];
  }
  return call.kind === 'CollectionCall' &&
    collectionOperations.get(call.operation)?.access === 'write'
    ? [0]
    : [];
}

function writes(body, routines) {
  const changed = new Set();
  walk(body, (item) => {
    for (const i of writableArguments(item, routines)) {
      const value = item.arguments[i];
      if (value?.kind === 'Name') {
        changed.add(value.name);
      }
    }
  });
  return changed;
}

// Both languages borrow non-scalar parameters. A returned string or a
// private mutable buffer needs its own storage. Only undo these copies in
// value positions of a binding or return, never arbitrary method calls.
export function borrowedValues(fn, reading) {
  const borrowed = new Set(
    fn.parameters
      .filter((p) =>
        ['text', 'source:str', 'array', 'array<real>'].includes(p.type)
      )
      .map((p) => p.name)
  );
  if (!borrowed.size) {
    return fn.body;
  }
  return rewrite(fn.body, (s) => {
    if (!['Return', 'Declaration', 'Assignment'].includes(s.kind)) {
      return s;
    }
    const value = s.value;
    if (!reading && value?.kind === 'Name' && borrowed.has(value.name)) {
      s.value = inheritOrigin(
        node('Call', { callee: `${value.name}.clone`, arguments: [] }),
        value
      );
    } else if (
      reading &&
      value?.kind === 'Call' &&
      value.callee.endsWith('.clone') &&
      !value.arguments.length
    ) {
      const receiver = value.callee.slice(0, -6);
      if (borrowed.has(receiver)) {
        s.value = inheritOrigin(name(receiver), value);
      }
    }
    return s;
  });
}

export function scalarBorrows(program, id) {
  if (!['blood', 'kova'].includes(id)) {
    return program;
  }
  const routines = new Map();
  let again = true;
  while (again) {
    again = false;
    for (const fn of program.functions) {
      const changed = writes(fn.body, routines);
      const positions = fn.parameters.flatMap((p, i) =>
        p.type === 'map' && (p.writable || changed.has(p.name)) ? [i] : []
      );
      if (positions.length > (routines.get(fn.name)?.length ?? 0)) {
        routines.set(fn.name, positions);
        again = true;
      }
    }
  }
  const body = (block) => {
    const changed = writes(block, routines);
    return rewrite(block, (item) => {
      if (item.kind === 'Declaration' && changed.has(item.name)) {
        return { ...item, mutable: true };
      }
      const writable = writableArguments(item, routines);
      const attached =
        item.attached ||
        (id === 'kova' &&
          item.kind === 'CollectionCall' &&
          collectionOperations.get(item.operation)?.access);
      if (attached) {
        item = { ...item, receiverOperator: writable.includes(0) ? '->' : '.' };
      }
      if (!attached && !writable.length) {
        return item;
      }
      return {
        ...item,
        arguments: item.arguments.map((arg, i) => {
          if (attached && i === 0) {
            return arg.kind === 'Call' ? { ...arg, asReceiver: true } : arg;
          }
          return writable.includes(i) && arg.kind === 'Name'
            ? { ...arg, name: `mut ${arg.name}` }
            : arg;
        }),
      };
    });
  };
  return {
    ...program,
    main: body(program.main),
    functions: program.functions.map((fn) => ({
      ...fn,
      body: body(borrowedValues(fn, false)),
      parameters: fn.parameters.map((p, i) =>
        routines.get(fn.name)?.includes(i) ? { ...p, writable: true } : p
      ),
    })),
  };
}
