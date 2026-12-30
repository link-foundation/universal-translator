// The host starts a worker with a small integer tag. A generated, checked
// dispatcher makes the callback a direct call, even in a fresh Wasm instance.
import {
  block,
  name,
  node,
  number,
  rewrite,
  sameMeaning,
  walk,
} from '../meta/tree.js';

const dispatcher = 'ut_worker_dispatch';

const fail = () => {
  throw new Error('Invalid machine worker dispatch');
};

function dispatch(ids, read = false) {
  const tag = read ? 'ut-worker-tag' : 'ut_worker_tag';
  const statements = ids.map((callee, index) =>
    node('If', {
      condition: node('Binary', {
        operator: 'equal',
        left: name(tag),
        right: number(index),
        type: 'boolean',
      }),
      then: block([
        node('Return', {
          value: node('Call', { callee, arguments: [], type: 'integer' }),
        }),
      ]),
    })
  );
  return node('Function', {
    name: read ? 'ut-worker-dispatch' : dispatcher,
    parameters: [{ name: tag, type: 'integer' }],
    body: block([...statements, node('Return', { value: number(0) })]),
    returnType: 'integer',
    comments: [],
  });
}

// A worker runs without shared memory or access to the caller's host table.
// Keep this route to closed computations on local integer values.
function pure(fn, untyped = false) {
  let valid =
    (untyped || fn?.returnType === 'integer') && fn.parameters.length === 0;
  if (valid) {
    walk(fn.body, (item) => {
      if (
        ![
          'Block',
          'Return',
          'Binary',
          'Unary',
          'Number',
          'Name',
          'Declaration',
          'Assignment',
          'If',
          'While',
          'Boolean',
        ].includes(item.kind)
      ) {
        valid = false;
      }
    });
  }
  return valid;
}
export function lowerWorkers(program) {
  const ids = [];
  walk(program, (item) => {
    if (item.kind === 'ThreadStart') {
      const [worker] = item.arguments;
      if (
        worker.kind !== 'FunctionReference' ||
        !pure(program.functions.find((fn) => fn.name === worker.name))
      ) {
        throw new Error(
          'Machine workers need a named zero-argument integer computation'
        );
      }
      if (!ids.includes(worker.name)) {
        ids.push(worker.name);
      }
    }
  });
  if (!ids.length) {
    return program;
  }
  if (program.functions.some((fn) => fn.name === dispatcher)) {
    return fail();
  }
  const lowered = rewrite(program, (item) =>
    item.kind === 'ThreadStart'
      ? { ...item, arguments: [number(ids.indexOf(item.arguments[0].name))] }
      : item
  );
  lowered.functions.unshift(dispatch(ids));
  return lowered;
}

export function readWorkers(program) {
  const [fn, ...functions] = program.functions;
  let workers = false;
  walk(program, (item) => {
    if (item.kind === 'ThreadStart') {
      workers = true;
    }
  });
  if (!workers) {
    return program;
  }
  if (fn?.name !== 'ut-worker-dispatch') {
    return fail();
  }
  const ids = fn.body.statements
    .slice(0, -1)
    .map((branch) => branch.then?.statements[0]?.value?.callee);
  if (
    !ids.length ||
    !sameMeaning(fn, dispatch(ids, true)) ||
    ids.some((id) => !functions.some((f) => f.name === id && pure(f, true)))
  ) {
    return fail();
  }
  const used = new Set();
  const decoded = rewrite({ ...program, functions }, (item) => {
    if (item.kind === 'Call' && item.callee === 'ut-worker-dispatch') {
      return fail();
    }
    if (item.kind !== 'ThreadStart') {
      return item;
    }
    const [key] = item.arguments;
    if (key.kind !== 'Number' || !ids[key.value]) {
      return fail();
    }
    used.add(key.value);
    return {
      ...item,
      arguments: [node('FunctionReference', { name: ids[key.value] })],
    };
  });
  return used.size === ids.length ? decoded : fail();
}
