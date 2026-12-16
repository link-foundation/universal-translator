// Specialize one closed, non-recursive integer helper at a single eager
// call site inside a search. Parameters are copied once per invocation.
// A return skips the rest of the block and exits an enclosing while.
import { block, name, node, number, rewrite, walk } from './tree.js';

const declare = (key, value) =>
  node('Declaration', { name: key, type: 'integer', mutable: true, value });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const enabled = (key) =>
  node('Binary', { operator: 'equal', left: name(key), right: number(1) });
const when = (condition, items) =>
  node('If', { condition, then: block(items) });
const privateNames = ['utresult', 'utactive', 'utrunning'];
const unsupported = () => {
  throw new RangeError('Unsupported SQLite helper');
};

function returning(value, inside) {
  return [
    set('utresult', value),
    set('utactive', number(0)),
    ...(inside ? [set('utrunning', number(0))] : []),
  ];
}

function guardedReturn(item) {
  const statements = item.then?.statements;
  return (
    item.kind === 'If' &&
    !item.otherwise &&
    statements.length === 1 &&
    statements[0].kind === 'Return' &&
    statements[0].value
  );
}

// An early return guards the entire suffix, keeping its declarations
// visible to subsequent statements. Only one loop is permitted here.
function specialize(items, inside = false) {
  const result = [];
  for (const [index, item] of items.entries()) {
    if (['Declaration', 'Assignment', 'Blank', 'Comment'].includes(item.kind)) {
      result.push(item);
      continue;
    }
    if (item.kind === 'Return' && item.value && index === items.length - 1) {
      result.push(...returning(item.value, inside));
      continue;
    }
    const value = guardedReturn(item);
    if (value) {
      result.push(when(item.condition, returning(value, inside)));
    } else if (item.kind === 'If' && !item.otherwise) {
      // Ordinary guarded writes are checked by the flow compiler, which
      // also rejects any unhandled return inside this arm.
      result.push(item);
      continue;
    } else if (!inside && item.kind === 'While') {
      const body = specialize(item.body.statements, true);
      result.push(
        declare('utrunning', number(1)),
        node('While', {
          condition: enabled('utrunning'),
          body: block([
            set('utrunning', number(0)),
            when(item.condition, [set('utrunning', number(1)), ...body]),
          ]),
        })
      );
    } else {
      unsupported();
    }
    const tail = items.slice(index + 1);
    if (tail.length) {
      result.push(when(enabled('utactive'), specialize(tail, inside)));
    }
    break;
  }
  return result;
}

function bindings(fn, main) {
  const declared = new Set(fn.parameters.map((p) => p.name));
  const locals = new Set(privateNames);
  let count = 0;
  let loops = 0;
  walk(fn.body, (item) => {
    if (item.kind === 'Call' || item.kind === 'Print') {
      unsupported();
    }
    if (item.kind === 'Declaration') {
      declared.add(item.name);
    }
    if (item.kind === 'While') {
      loops++;
    }
    count++;
  });
  if (count > 192 || loops > 1) {
    unsupported();
  }
  for (const key of declared) {
    if (locals.has(key)) {
      unsupported();
    }
    locals.add(key);
  }
  walk(fn.body, (item) => {
    if (
      ['Name', 'Assignment'].includes(item.kind) &&
      !declared.has(item.name)
    ) {
      unsupported();
    }
  });
  walk(main, (item) => {
    if (locals.has(item.name) || locals.has(item.variable)) {
      unsupported();
    }
  });
}

function inline(item, fn) {
  const field = item.kind === 'If' ? 'condition' : 'value';
  if (
    !['Declaration', 'Assignment', 'Print', 'If'].includes(item.kind) ||
    !item[field]
  ) {
    return undefined;
  }
  let call;
  const value = rewrite(item[field], (part) => {
    if (part.kind !== 'Call') {
      return part;
    }
    if (
      call ||
      part.callee !== fn.name ||
      part.arguments.length !== fn.parameters.length
    ) {
      unsupported();
    }
    call = part;
    return name('utresult');
  });
  if (!call) {
    return undefined;
  }
  return [
    ...fn.parameters.map((p, i) => declare(p.name, call.arguments[i])),
    declare('utresult', number(0)),
    declare('utactive', number(1)),
    ...specialize(fn.body.statements),
    { ...item, [field]: value },
  ];
}

function expand(program, fn) {
  bindings(fn, program.main);
  let used = false;
  const statements = program.main.statements.map((loop) => {
    if (!['While', 'CountingLoop'].includes(loop.kind)) {
      return loop;
    }
    const items = loop.body.statements.flatMap((item) => {
      const result = inline(item, fn);
      if (!result) {
        return [item];
      }
      if (used) {
        unsupported();
      }
      used = true;
      return result;
    });
    return { ...loop, body: block(items) };
  });
  return used
    ? { ...program, functions: [], main: { ...program.main, statements } }
    : undefined;
}

export function inlineIntegerHelper(program, functionFields) {
  const [fn] = program.functions;
  if (
    program.functions.length !== 1 ||
    fn.kind !== 'Function' ||
    program.mainParameters?.length ||
    !Object.keys(fn).every((key) => functionFields.has(key)) ||
    fn.returnType !== 'integer' ||
    !fn.parameters?.every((p) => p.type === 'integer') ||
    fn.body?.statements?.at(-1)?.kind !== 'Return'
  ) {
    return undefined;
  }
  try {
    return expand(program, fn);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return undefined;
  }
}
