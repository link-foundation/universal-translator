// C cannot return a local array by value. For a single direct consumer,
// move the allocation into the caller and pass it as the final parameter.
// Only lengths determined entirely by the caller's array arguments qualify.
import { block, name, node, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';
import { splitVersion } from './versions.js';

const temporary = (fn) => `ut-out-${fn.name}`;
const array = (id) => ({ ...name(id), type: 'array' });
const named = (v, id) => v?.kind === 'Name' && v.name === id;
const last = (call) => call?.kind === 'Call' && call.arguments.at(-1);
const result = (stmt) => stmt?.kind === 'Return' && stmt.value;
const forwarded = (call, params) =>
  call.arguments.length === params.length &&
  params.every(
    (p, i) => p.type === 'array' && named(call.arguments[i], p.name)
  );

function singleUse(program, producer, body, binding) {
  let uses = 0,
    valid = true;
  walk(program, (n) => {
    if (
      n.callee === producer.name ||
      (n.kind === 'FunctionReference' && n.name === producer.name)
    ) {
      uses++;
    }
  });
  walk(body, (n) => {
    if (
      n.kind === 'Return' ||
      (n.name === binding && ['Assignment', 'Declaration'].includes(n.kind)) ||
      n.variable === binding
    ) {
      valid = false;
    }
  });
  return uses === 1 && valid;
}

const hasOffset = (length) =>
  length.kind === 'Binary' &&
  length.operator === 'add' &&
  length.right.kind === 'Number' &&
  Number.isSafeInteger(length.right.value) &&
  length.right.value >= 0;

function moveStorage(declaration, binding, from, to) {
  if (
    declaration?.kind !== 'Declaration' ||
    declaration.type !== 'array' ||
    declaration.value?.kind !== 'NewArray' ||
    declaration.value.fill.kind !== 'Number' ||
    declaration.value.fill.value !== 0
  ) {
    return;
  }
  const { length } = declaration.value;
  const plus = hasOffset(length);
  const base = plus ? length.left : length;
  if (base.kind !== 'Length' || base.array.kind !== 'Name') {
    return;
  }
  const i = from.findIndex((p) => p.name === base.array.name);
  if (i < 0 || !to[i]) {
    return;
  }
  const moved = { ...base, array: array(to[i].name) };
  return {
    ...declaration,
    name: binding,
    mutable: false,
    elementsAssigned: true,
    value: {
      ...declaration.value,
      length: plus ? { ...length, left: moved } : moved,
    },
  };
}

function consumer(wrapper) {
  if (!['integer', 'real', 'text', 'boolean'].includes(wrapper.returnType)) {
    return;
  }
  const expression = result(wrapper.body?.statements.at(-1));
  if (
    !last(expression) ||
    !expression.arguments
      .slice(0, -1)
      .every((arg) => wrapper.parameters.some((p) => named(arg, p.name)))
  ) {
    return;
  }
  return expression;
}

function replace(fn, parameters, returnType, statements) {
  return { ...fn, parameters, returnType, body: { ...fn.body, statements } };
}

function consume(expression, value) {
  return node('Return', {
    value: {
      ...expression,
      arguments: [...expression.arguments.slice(0, -1), value],
    },
  });
}

function lower(program, wrapper, producer, expression) {
  const call = last(expression);
  if (
    producer.returnType !== 'array' ||
    !producer.body ||
    wrapper.body.statements.length !== 1 ||
    producer.parameters.length !== wrapper.parameters.length ||
    !producer.parameters.every((p) => p.type === 'array') ||
    !forwarded(call, wrapper.parameters)
  ) {
    return;
  }
  const [declaration, ...rest] = producer.body.statements;
  const returned = result(rest.pop());
  const id = temporary(producer);
  if (
    !declaration ||
    !named(returned, declaration.name) ||
    namesOf(program, (s) => s).has(id) ||
    !singleUse(program, producer, block(rest), declaration.name)
  ) {
    return;
  }
  const storage = moveStorage(
    declaration,
    id,
    producer.parameters,
    wrapper.parameters
  );
  if (!storage) {
    return;
  }
  const output = { name: declaration.name, type: 'array' };
  const write = node('Evaluate', {
    expression: {
      ...call,
      type: 'nothing',
      arguments: [...call.arguments, array(id)],
    },
  });
  return [
    replace(producer, [...producer.parameters, output], 'nothing', rest),
    replace(wrapper, wrapper.parameters, wrapper.returnType, [
      storage,
      write,
      consume(expression, array(id)),
    ]),
  ];
}

function raise(program, wrapper, producer, expression) {
  const [storage, evaluation] = wrapper.body.statements;
  const id = temporary(producer);
  const output = producer.parameters.at(-1);
  if (
    producer.returnType !== 'nothing' ||
    !producer.body ||
    output?.type !== 'array' ||
    wrapper.body.statements.length !== 3 ||
    storage.name !== id ||
    !named(last(expression), id) ||
    !forwarded(evaluation.expression, [
      ...wrapper.parameters,
      { name: id, type: 'array' },
    ])
  ) {
    return;
  }
  const parameters = producer.parameters.slice(0, -1);
  if (
    parameters.length !== wrapper.parameters.length ||
    !parameters.every((p) => p.type === 'array') ||
    !singleUse(program, producer, producer.body, output.name)
  ) {
    return;
  }
  const declaration = moveStorage(
    storage,
    output.name,
    wrapper.parameters,
    parameters
  );
  if (!declaration) {
    return;
  }
  const value = {
    ...evaluation.expression,
    arguments: evaluation.expression.arguments.slice(0, -1),
  };
  const statements = [
    declaration,
    ...producer.body.statements,
    node('Return', { value: array(output.name) }),
  ];
  return [
    replace(producer, parameters, 'array', statements),
    replace(wrapper, wrapper.parameters, wrapper.returnType, [
      consume(expression, value),
    ]),
  ];
}

function adapt(program, reading) {
  const functions = [...program.functions];
  for (const [i, wrapper] of functions.entries()) {
    const expression = consumer(wrapper);
    if (!expression) {
      continue;
    }
    const second = wrapper.body.statements[1];
    const call = reading
      ? second?.kind === 'Evaluate' && second.expression
      : last(expression);
    if (call?.kind !== 'Call') {
      continue;
    }
    const j = functions.findIndex((fn) => fn.name === call.callee);
    if (j < 0 || i === j) {
      continue;
    }
    const changes = (reading ? raise : lower)(
      program,
      wrapper,
      functions[j],
      expression
    );
    if (changes) {
      [functions[j], functions[i]] = changes;
    }
  }
  return { ...program, functions };
}

export function lowerCArrayResults(program, { to }) {
  return to === 'c' ? adapt(program, false) : program;
}

export function raiseCArrayResults(program, { from } = {}) {
  return from && splitVersion(from).id === 'c' ? adapt(program, true) : program;
}
