// A nested call followed by a tail call only needs the caller's arguments
// and the completed result. The ordinary SQLite flow checker validates the
// stack bounds, arithmetic and termination before emitting a recursive query.
import { block, name, node, number, walk } from './tree.js';

const depth = 'utframedepth';
const ready = 'utframeready';
const row = 'utframerow';
const stack = (i) => `utframestack${i}`;
const next = (i) => `utframenext${i}`;
const input = (i) => `utframeinput${i}`;
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const at = (key, i) => node('Index', { array: name(key), index: name(i) });
const assign = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const variable = (key, value, type = 'integer') =>
  node('Declaration', { name: key, type, value, mutable: true });
const branch = (condition, items) =>
  node('If', { condition, then: block(items) });
const resume = () => node('LoopControl', { action: 'continue' });

function scalar(value, names) {
  let valid = true;
  walk(value, (v) => {
    valid &&=
      (v.kind === 'Binary' && v.type !== 'real') ||
      (v.kind === 'Number' && v.type === 'integer') ||
      (v.kind === 'Name' && names.has(v.name));
  });
  return valid;
}

function call(v, fn, names) {
  return (
    v?.kind === 'Call' &&
    v.callee === fn.name &&
    v.arguments.length === fn.parameters.length &&
    v.arguments.every((arg) => scalar(arg, names))
  );
}

function argumentsByColumn(fn, main) {
  const columns = fn.parameters.map(() => []);
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    if (
      item.kind !== 'Print' ||
      !item.newline ||
      !call(item.value, fn, new Set()) ||
      item.value.arguments.some((arg) => arg.kind !== 'Number')
    ) {
      return;
    }
    item.value.arguments.forEach((arg, i) => columns[i].push(arg));
  }
  if (columns[0].length && columns[0].length <= 64) {
    return columns;
  }
}

// Keep the guards in source order, with one exit per base case.
function guards(items, names, result) {
  const tests = [];
  for (const item of items) {
    const body = item.then?.statements;
    if (
      item.kind !== 'If' ||
      item.otherwise ||
      body?.length !== 1 ||
      body[0].kind !== 'Return' ||
      !scalar(item.condition, names) ||
      !scalar(body[0].value, names)
    ) {
      return;
    }
    tests.push(
      branch(item.condition, [
        assign(result, body[0].value),
        assign(ready, number(1)),
        resume(),
      ])
    );
  }
  return tests;
}

function transitions(fn, keys) {
  const names = new Set(keys);
  const items = fn.body.statements;
  const inner = items.at(-2);
  const tail = items.at(-1);
  if (
    items.length < 3 ||
    inner.kind !== 'Declaration' ||
    inner.type !== 'integer' ||
    inner.mutable ||
    names.has(inner.name) ||
    inner.name.startsWith('utframe') ||
    !call(inner.value, fn, names) ||
    tail.kind !== 'Return' ||
    !call(tail.value, fn, new Set([...keys, inner.name]))
  ) {
    return;
  }
  const tests = guards(items.slice(0, -2), names, inner.name);
  if (!tests) {
    return;
  }
  // Evaluate all arguments before replacing any of the current bindings.
  const transfer = (expr) => [
    ...expr.arguments.map((arg, i) => assign(next(i), arg)),
    ...keys.map((key, i) => assign(key, name(next(i)))),
  ];
  const unwind = branch(binary('equal', name(ready), number(1)), [
    branch(binary('equal', name(depth), number(0)), [
      node('LoopControl', { action: 'break' }),
    ]),
    assign(depth, binary('subtract', name(depth), number(1))),
    ...keys.map((key, i) => assign(key, at(stack(i), depth))),
    ...transfer(tail.value),
    assign(ready, number(0)),
    resume(),
  ]);
  const descend = keys.map((key, i) =>
    node('IndexAssignment', {
      name: stack(i),
      index: name(depth),
      value: name(key),
    })
  );
  const body = block([
    unwind,
    ...tests,
    ...descend,
    assign(depth, binary('add', name(depth), number(1))),
    ...transfer(inner.value),
  ]);
  return [
    variable(inner.name, number(0)),
    node('While', {
      condition: binary('greaterOrEqual', name(depth), number(0)),
      body,
    }),
    node('Print', { value: name(inner.name), newline: true }),
  ];
}

function eligible(fn, fields) {
  return (
    fn.kind === 'Function' &&
    fn.returnType === 'integer' &&
    fn.parameters.length >= 1 &&
    fn.parameters.length <= 4 &&
    fn.parameters.every(
      (p) => p.type === 'integer' && !p.name.startsWith('utframe')
    ) &&
    !fn.comments?.length &&
    Object.keys(fn).every((key) => fields.has(key))
  );
}

export function specializeContinuations(program, fields) {
  const [fn] = program.functions;
  if (
    program.functions.length !== 1 ||
    program.mainParameters?.length ||
    !eligible(fn, fields)
  ) {
    return;
  }
  const keys = fn.parameters.map((p) => p.name);
  if (new Set(keys).size !== keys.length) {
    return;
  }
  const steps = transitions(fn, keys);
  const columns = steps && argumentsByColumn(fn, program.main);
  if (!columns) {
    return;
  }
  const statements = columns.map((elements, i) =>
    variable(input(i), node('ArrayLiteral', { elements }), 'array')
  );
  const init = keys.flatMap((key, i) => [
    variable(key, at(input(i), row)),
    variable(next(i), number(0)),
    {
      ...variable(
        stack(i),
        node('NewArray', { length: number(64), fill: number(0) }),
        'array'
      ),
      elementsAssigned: true,
    },
  ]);
  statements.push(
    node('CountingLoop', {
      variable: row,
      start: number(0),
      end: number(columns[0].length),
      body: block([
        ...init,
        variable(depth, number(0)),
        variable(ready, number(0)),
        ...steps,
      ]),
    })
  );
  return { ...program, functions: [], main: { ...program.main, statements } };
}
