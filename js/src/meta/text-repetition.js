// A shared append loop for Python repetition and its bounded SQLite form.
import { block, node, number, sameMeaning, text } from './tree.js';
import { closedMain, executable } from './sql-recurrence.js';
import { sqliteWritesUnescaped } from './sql-values.js';

const typedName = (name, type) => node('Name', { name, type });
const returned = (value) => node('Return', { value });

export function repetitionFunction(name, reversed, countType, fresh) {
  const word = fresh('repeat-value');
  const count = fresh('repeat-count');
  const value = typedName(word, 'text');
  const times = typedName(count, countType);
  let statements;
  if (countType === 'boolean') {
    statements = [
      node('If', { condition: times, then: block([returned(value)]) }),
      returned({ ...text(''), type: 'text' }),
    ];
  } else {
    const result = fresh('repeat-result');
    const index = fresh('repeat-index');
    const built = typedName(result, 'text');
    statements = [
      node('Declaration', {
        name: result,
        type: 'text',
        value: { ...text(''), type: 'text' },
        mutable: true,
      }),
      node('CountingLoop', {
        variable: index,
        start: { ...number(0), type: 'integer' },
        end: times,
        body: block([
          node('Assignment', {
            name: result,
            operator: '=',
            value: node('Interpolation', {
              parts: [built, value],
              type: 'text',
            }),
          }),
        ]),
      }),
      returned(built),
    ];
  }
  const parameters = [
    { name: word, type: 'text' },
    { name: count, type: countType },
  ];
  return node('Function', {
    name,
    parameters: reversed ? parameters.reverse() : parameters,
    returnType: 'text',
    blankAfter: true,
    body: block(statements),
    comments: [],
  });
}

// Check the complete function and all of its arguments before accepting an
// append loop. Matching only the first assignment could discard side effects.
function matchesLoop(fn, reversed) {
  const [word, count] = reversed ? [...fn.parameters].reverse() : fn.parameters;
  const [result, loop] = executable(fn.body?.statements) ?? [];
  const roles = {
    'repeat-value': word?.name,
    'repeat-count': count?.name,
    'repeat-result': result?.name,
    'repeat-index': loop?.variable,
  };
  const names = Object.values(roles);
  return (
    word?.type === 'text' &&
    count?.type === 'integer' &&
    fn.returnType === 'text' &&
    names.every(Boolean) &&
    new Set(names).size === 4 &&
    sameMeaning(
      fn,
      repetitionFunction(fn.name, reversed, 'integer', (role) => roles[role])
    )
  );
}

// SQLite materializes every prefix of the result. Bound cumulative work,
// including rows whose repeated string is empty.
export function boundedRepetitions(rows) {
  if (!rows.length || rows.length > 4096) {
    return false;
  }
  let cost = 0;
  for (const [word, n] of rows) {
    if (
      !sqliteWritesUnescaped(word) ||
      !Number.isSafeInteger(n) ||
      Object.is(n, -0) ||
      n < 0 ||
      n > 4096
    ) {
      return false;
    }
    cost += ((1 + word.length) * (n + 1) * (n + 2)) / 2;
  }
  return cost <= 8_000_000;
}

// Follow only pure forwarding functions. Each parameter must be passed
// once, in a position of the same type, so argument order may change.
function repetitionOrder(fn, functions, used) {
  const path = new Set();
  let reversed;
  while (fn && !path.has(fn.name)) {
    path.add(fn.name);
    used.add(fn.name);
    if (
      fn.kind !== 'Function' ||
      fn.returnType !== 'text' ||
      fn.parameters?.length !== 2
    ) {
      return;
    }
    const params = fn.parameters;
    const swap = params[0].type === 'integer';
    reversed ??= swap;
    if (matchesLoop(fn, swap)) {
      return reversed;
    }
    fn = forwardedFunction(fn, functions);
  }
}

function forwardedFunction(fn, functions) {
  const params = fn.parameters;
  const [result, extra] = fn.body.statements;
  const call = result?.value;
  const next = functions.get(call?.callee);
  if (
    extra ||
    result?.kind !== 'Return' ||
    call?.kind !== 'Call' ||
    call.arguments.length !== 2 ||
    next?.parameters?.length !== 2 ||
    params[0].name === params[1].name ||
    !call.arguments.every(
      (arg, i) =>
        arg.kind === 'Name' &&
        params.some(
          (p) => p.name === arg.name && p.type === next.parameters[i].type
        )
    ) ||
    call.arguments[0].name === call.arguments[1].name
  ) {
    return;
  }
  return next;
}

function repetitionArguments(item, functions, used) {
  const call = item.value;
  if (
    item.kind !== 'Print' ||
    item.newline !== true ||
    call?.kind !== 'Call' ||
    call.arguments.length !== 2
  ) {
    return;
  }
  const reversed = repetitionOrder(functions.get(call.callee), functions, used);
  const [word, count] = reversed
    ? [...call.arguments].reverse()
    : call.arguments;
  if (
    reversed === undefined ||
    word.kind !== 'Text' ||
    count.kind !== 'Number' ||
    count.type === 'real'
  ) {
    return;
  }
  return [word.value, count.value];
}

export function planRepetitions(program) {
  const body = executable(closedMain(program));
  if (
    !body?.length ||
    !program.functions?.length ||
    program.functions.length > 16
  ) {
    return;
  }
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  const used = new Set();
  const rows = [];
  for (const item of body) {
    const row = repetitionArguments(item, functions, used);
    if (!row) {
      return;
    }
    rows.push(row);
  }
  return used.size === program.functions.length && boundedRepetitions(rows)
    ? rows
    : undefined;
}

export function liftRepetitions(rows) {
  const callee = 'sqlite-repeat';
  return [
    repetitionFunction(callee, false, 'integer', (role) => role),
    ...rows.map(([word, n]) =>
      node('Print', {
        newline: true,
        value: node('Call', { callee, arguments: [text(word), number(n)] }),
      })
    ),
  ];
}
