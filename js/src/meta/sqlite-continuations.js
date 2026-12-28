// Save suspended calls in SQLite vector columns. The ordinary flow checker
// validates stack bounds, arithmetic, output size and termination.
import { block, name, node, number, rewrite, text, walk } from './tree.js';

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
function guards(items, names, result, flag, state, tail) {
  const tests = [];
  for (const item of items) {
    const body = item.then?.statements;
    if (
      item.kind !== 'If' ||
      item.otherwise ||
      body?.length !== 1 ||
      body[0].kind !== 'Return' ||
      !scalar(item.condition, names)
    ) {
      return;
    }
    const exit = body[0].value;
    if (!scalar(exit, names)) {
      const steps = tail?.(exit);
      if (!steps) {
        return;
      }
      tests.push(branch(item.condition, [...steps, resume()]));
      continue;
    }
    tests.push(
      branch(item.condition, [
        assign(result, exit),
        assign(flag, number(state)),
        resume(),
      ])
    );
  }
  return tests;
}

// A directly nested argument uses the same continuation as a named
// intermediate. All other arguments must be pure scalar expressions.
function nestedCall(fn, keys) {
  const names = new Set(keys);
  const items = fn.body.statements;
  const inner = items.at(-2);
  const tail = items.at(-1);
  if (
    items.length < 2 ||
    tail.kind !== 'Return' ||
    tail.value.kind !== 'Call'
  ) {
    return;
  }
  if (inner.kind === 'Declaration') {
    if (
      inner.type !== 'integer' ||
      inner.mutable ||
      names.has(inner.name) ||
      inner.name.startsWith('utframe') ||
      !call(inner.value, fn, names) ||
      !call(tail.value, fn, new Set([...keys, inner.name]))
    ) {
      return;
    }
    return {
      result: inner.name,
      descend: inner.value,
      outer: tail.value,
      tests: items.slice(0, -2),
    };
  }
  return directCall(fn, names, tail.value, items.slice(0, -1));
}

function directCall(fn, names, expr, tests) {
  const result = 'utframeresult';
  const args = expr.arguments;
  const index = args.findIndex((arg) => arg.kind === 'Call');
  if (
    index < 0 ||
    !call(args[index], fn, names) ||
    args.some((arg, i) => i !== index && !scalar(arg, names))
  ) {
    return;
  }
  const outer = {
    ...expr,
    arguments: args.map((arg, i) => (i === index ? name(result) : arg)),
  };
  if (!call(outer, fn, new Set([...names, result]))) {
    return;
  }
  return { result, descend: args[index], outer, tests };
}

function transitions(fn, keys) {
  const nested = nestedCall(fn, keys);
  if (!nested?.tests.length) {
    return;
  }
  const { result, outer } = nested;
  const names = new Set(keys);
  // Evaluate all arguments before replacing any of the current bindings.
  const transfer = (expr) => [
    ...expr.arguments.map((arg, i) => assign(next(i), arg)),
    ...keys.map((key, i) => assign(key, name(next(i)))),
  ];
  // A guarded tail call replaces the arguments without pushing a frame.
  const tests = guards(nested.tests, names, result, ready, 1, (expr) =>
    call(expr, fn, names) ? transfer(expr) : undefined
  );
  if (!tests) {
    return;
  }
  const unwind = branch(binary('equal', name(ready), number(1)), [
    branch(binary('equal', name(depth), number(0)), [
      node('LoopControl', { action: 'break' }),
    ]),
    assign(depth, binary('subtract', name(depth), number(1))),
    ...keys.map((key, i) => assign(key, at(stack(i), depth))),
    ...transfer(outer),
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
    ...transfer(nested.descend),
  ]);
  return [
    variable(result, number(0)),
    node('While', {
      condition: binary('greaterOrEqual', name(depth), number(0)),
      body,
    }),
    node('Print', { value: name(result), newline: true }),
  ];
}

function eligible(fn, fields, result = 'integer') {
  return (
    fn.kind === 'Function' &&
    fn.returnType === result &&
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
  if (program.functions.length > 1 && !program.mainParameters?.length) {
    return dispatch(program, fields);
  }
  const [fn] = program.functions;
  if (
    program.functions.length !== 1 ||
    program.mainParameters?.length ||
    !eligible(fn, fields, fn.returnType === 'text' ? 'text' : 'integer')
  ) {
    return;
  }
  const keys = fn.parameters.map((p) => p.name);
  if (new Set(keys).size !== keys.length) {
    return;
  }
  const steps =
    fn.returnType === 'text'
      ? textTransitions(fn, keys)
      : transitions(fn, keys);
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

// A unary call chain can use one register for both argument and result.
// Save deferred calls and arithmetic in reverse evaluation order. A zero
// instruction pops a continuation, including the caller's saved argument.
const pc = 'utframepc';
const value = 'utframevalue';
const saved = 'utframesaved';
const is = (i) => binary('equal', name(pc), number(i));
const push = (i) => [
  ...[number(i), name(value)].map((v, j) =>
    node('IndexAssignment', { name: stack(j), index: name(depth), value: v })
  ),
  assign(depth, binary('add', name(depth), number(1))),
];
const target = (ids, expr) =>
  expr?.kind === 'Call' && expr.arguments.length === 1 && ids.get(expr.callee);

function callColumns(program, ids) {
  const columns = [[], []];
  for (const item of program.main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const id = target(ids, item.value);
    if (item.kind !== 'Print' || !item.newline || !id) {
      return;
    }
    const arg = item.value.arguments[0];
    if (arg.kind !== 'Number' || arg.type !== 'integer') {
      return;
    }
    columns[0].push(number(id));
    columns[1].push(arg);
  }
  if (!columns[0].length || columns[0].length > 64) {
    return;
  }

  return columns;
}
const bind = (expr, key) =>
  rewrite(expr, (v) => (v.kind === 'Name' ? name(key) : v));

function deferredArithmetic(expr, keys) {
  const left = scalar(expr.left, keys);
  const operand = left ? expr.left : expr.right;
  if (
    !scalar(operand, keys) ||
    !['add', 'subtract', 'multiply'].includes(expr.operator) ||
    expr.type === 'real'
  ) {
    return;
  }
  const combine = {
    ...expr,
    [left ? 'left' : 'right']: bind(operand, saved),
    [left ? 'right' : 'left']: name(value),
  };

  return { combine, callExpr: left ? expr.right : expr.left };
}
function dispatchFunction(fn, ids, body) {
  const id = ids.get(fn.name);
  const keys = new Set([fn.parameters[0].name]);
  const items = fn.body.statements;
  const tail = items.at(-1);
  if (items.length < 2 || tail.kind !== 'Return') {
    return;
  }

  const steps = guards(items.slice(0, -1), keys, value, pc, 0)?.map((item) =>
    rewrite(item, (v) =>
      v.kind === 'Name' && keys.has(v.name) ? name(value) : v
    )
  );
  if (!steps) {
    return;
  }
  let expr = tail.value;
  if (expr.kind === 'Binary') {
    const deferred = deferredArithmetic(expr, keys);
    if (!deferred) {
      return;
    }
    const { combine, callExpr } = deferred;
    body.push(
      branch(is(ids.size + id), [
        assign(value, combine),
        assign(pc, number(0)),
        resume(),
      ])
    );
    steps.push(...push(ids.size + id));
    expr = callExpr;
  }
  while (target(ids, expr) && target(ids, expr.arguments[0])) {
    steps.push(...push(target(ids, expr)));
    expr = expr.arguments[0];
  }
  const callee = target(ids, expr);
  if (!callee || !scalar(expr.arguments[0], keys)) {
    return;
  }
  steps.push(
    assign(value, bind(expr.arguments[0], value)),
    assign(pc, number(callee)),
    resume()
  );
  return branch(is(id), steps);
}
function dispatch(program, fields) {
  const functions = program.functions;
  const ids = new Map(functions.map((fn, i) => [fn.name, i + 1]));
  if (functions.length > 4 || ids.size !== functions.length) {
    return;
  }

  const columns = callColumns(program, ids);
  if (!columns) {
    return;
  }
  const body = [
    branch(is(0), [
      branch(binary('equal', name(depth), number(0)), [
        node('LoopControl', { action: 'break' }),
      ]),
      assign(depth, binary('subtract', name(depth), number(1))),
      assign(pc, at(stack(0), depth)),
      assign(saved, at(stack(1), depth)),
    ]),
  ];
  for (const fn of functions) {
    if (!eligible(fn, fields) || fn.parameters.length !== 1) {
      return;
    }

    const step = dispatchFunction(fn, ids, body);
    if (!step) {
      return;
    }
    body.push(step);
  }
  const statements = columns.map((elements, i) =>
    variable(input(i), node('ArrayLiteral', { elements }), 'array')
  );
  statements.push(
    node('CountingLoop', {
      variable: row,
      start: number(0),
      end: number(columns[0].length),
      body: block([
        variable(pc, at(input(0), row)),
        variable(value, at(input(1), row)),
        variable(saved, number(0)),
        variable(depth, number(0)),
        ...columns.map((_, i) => ({
          ...variable(
            stack(i),
            node('NewArray', { length: number(64), fill: number(0) }),
            'array'
          ),
          elementsAssigned: true,
        })),
        node('While', {
          condition: binary('greaterOrEqual', name(depth), number(0)),
          body: block(body),
        }),
        node('Print', { value: name(value), newline: true }),
      ]),
    })
  );
  return { ...program, functions: [], main: { ...program.main, statements } };
}

// An append-only result never needs to be read by a recursive callee.
// Emit all fragments into one string, saving only arguments and the next
// append position. Guards depend solely on the restored arguments.
const output = 'utframeoutput';
const append = (parts) =>
  assign(
    output,
    node('Interpolation', { type: 'text', parts: [name(output), ...parts] })
  );
function appendedParts(stmt, local, fn, names) {
  if (
    stmt.kind !== 'Assignment' ||
    stmt.name !== local ||
    stmt.operator !== '=' ||
    stmt.value.kind !== 'Interpolation'
  ) {
    return;
  }
  const [prefix, ...parts] = stmt.value.parts;
  if (prefix?.kind !== 'Name' || prefix.name !== local || !parts.length) {
    return;
  }
  for (const part of parts) {
    if (
      part.kind !== 'Text' &&
      !scalar(part, names) &&
      !call(part, fn, names)
    ) {
      return;
    }
  }
  return parts;
}
function fragments(fn, keys, local, items) {
  const sequence = [];
  const names = new Set(keys);
  for (const item of items) {
    const guard = item.kind === 'If' ? item.condition : undefined;
    if (guard && (item.otherwise || !scalar(guard, names))) {
      return;
    }
    for (const stmt of guard ? item.then.statements : [item]) {
      const parts = appendedParts(stmt, local, fn, names);
      if (!parts) {
        return;
      }
      for (const part of parts) {
        if (part.kind === 'Text' && part.value === '') {
          continue;
        }
        sequence.push({ guard, part });
        if (sequence.length > 64) {
          return;
        }
      }
    }
  }
  if (sequence.some(({ part }) => part.kind === 'Call')) {
    return sequence;
  }
}
function textEntry(items, keys, initial, exit) {
  const body = [];
  const entry = () => binary('equal', name(ready), number(0));
  for (const item of items) {
    const exits = item.then?.statements;
    if (
      item.kind !== 'If' ||
      item.otherwise ||
      !scalar(item.condition, new Set(keys)) ||
      exits?.length !== 1 ||
      exits[0].kind !== 'Return' ||
      exits[0].value.kind !== 'Text'
    ) {
      return;
    }
    // An empty return only advances the frame. Template literals lose empty parts.
    const part = exits[0].value;
    const steps = part.value ? [append([part])] : [];
    steps.push(assign(ready, number(exit)));
    body.push(branch(entry(), [branch(item.condition, steps)]));
  }
  if (initial.value) {
    body.push(branch(entry(), [append([initial])]));
  }

  return body;
}
function textTransitions(fn, keys) {
  const items = fn.body.statements;
  const start = items.findIndex((item) => item.kind === 'Declaration');
  if (start < 0) {
    return;
  }
  const local = items[start],
    end = items.at(-1);
  if (
    local.type !== 'text' ||
    !local.mutable ||
    local.value.kind !== 'Text' ||
    keys.includes(local.name) ||
    end.kind !== 'Return' ||
    end.value.kind !== 'Name' ||
    end.value.name !== local.name
  ) {
    return;
  }
  const sequence = fragments(fn, keys, local.name, items.slice(start + 1, -1));
  if (!sequence) {
    return;
  }

  const body = textEntry(
    items.slice(0, start),
    keys,
    local.value,
    sequence.length + 1
  );
  if (!body) {
    return;
  }
  const frame = [...keys, ready];
  for (const [i, { part, guard }] of sequence.entries()) {
    const steps =
      part.kind === 'Call'
        ? [
            ...frame.map((key, j) =>
              node('IndexAssignment', {
                name: stack(j),
                index: name(depth),
                value: key === ready ? number(i + 1) : name(key),
              })
            ),
            assign(depth, binary('add', name(depth), number(1))),
            ...part.arguments.map((arg, j) => assign(next(j), arg)),
            ...keys.map((key, j) => assign(key, name(next(j)))),
            assign(ready, number(0)),
            resume(),
          ]
        : [append([part])];
    body.push(
      branch(
        binary('lessOrEqual', name(ready), number(i)),
        guard ? [branch(guard, steps)] : steps
      )
    );
  }
  body.push(
    branch(binary('equal', name(depth), number(0)), [
      node('LoopControl', { action: 'break' }),
    ]),
    assign(depth, binary('subtract', name(depth), number(1))),
    ...frame.map((key, j) => assign(key, at(stack(j), depth)))
  );
  return [
    {
      ...variable(
        stack(keys.length),
        node('NewArray', { length: number(64), fill: number(0) }),
        'array'
      ),
      elementsAssigned: true,
    },
    variable(output, text(''), 'text'),
    node('While', {
      condition: binary('greaterOrEqual', name(depth), number(0)),
      body: block(body),
    }),
    node('Print', { value: name(output), newline: true }),
  ];
}
