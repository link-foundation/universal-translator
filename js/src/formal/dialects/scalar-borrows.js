import { collectionOperations } from '../../meta/collections.js';
import { rewrite, walk } from '../../meta/tree.js';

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
      body: body(fn.body),
      parameters: fn.parameters.map((p, i) =>
        routines.get(fn.name)?.includes(i) ? { ...p, writable: true } : p
      ),
    })),
  };
}
