// C cannot return a local array by value. For a single direct consumer,
// move the allocation into the caller and pass it as the final parameter.
// Only lengths determined entirely by the caller's arguments qualify.
import { block, name, node, number, rewrite, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';
import { splitVersion } from './versions.js';

const temporary = (fn) => `ut-out-${fn.name}`;
const array = (id, type = 'array') => ({ ...name(id), type });
const numericArray = (type) => type === 'array' || type === 'array<real>';
const compatible = (params, inputs) =>
  params.length === inputs.length &&
  params.every(
    ({ type }, i) =>
      (numericArray(type) || type === 'integer') && type === inputs[i].type
  );
const named = (v, id) => v?.kind === 'Name' && v.name === id;
const result = (stmt) => stmt?.kind === 'Return' && stmt.value;
const forwarded = (call, params) =>
  call.arguments.length === params.length &&
  params.every((p, i) => named(call.arguments[i], p.name));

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

// A pure bound can be evaluated before the call. Rename by position, and
// reject local values or calls whose evaluation would move across a scope.
function movedBound(bound, from, to) {
  if (bound.kind === 'Binary' && ['add', 'multiply'].includes(bound.operator)) {
    const left = movedBound(bound.left, from, to);
    const right = movedBound(bound.right, from, to);
    return left && right && { ...bound, left, right };
  }
  if (
    bound.kind === 'Number' &&
    Number.isSafeInteger(bound.value) &&
    bound.value >= 0
  ) {
    return bound;
  }
  const length = bound.kind === 'Length';
  const i = from.findIndex((p) => named(length ? bound.array : bound, p.name));
  if (i < 0) {
    return;
  }
  const { name: id, type } = to[i];
  if (length && numericArray(type)) {
    return { ...bound, array: array(id, type) };
  }
  if (!length && type === 'integer') {
    return { ...bound, name: id };
  }
}

function moveStorage(declaration, binding, from, to) {
  if (
    declaration?.kind !== 'Declaration' ||
    !numericArray(declaration.type) ||
    declaration.value?.kind !== 'NewArray' ||
    declaration.value.fill.kind !== 'Number' ||
    declaration.value.fill.value !== 0
  ) {
    return;
  }
  const length = movedBound(declaration.value.length, from, to);
  if (!length) {
    return;
  }
  return {
    ...declaration,
    name: binding,
    mutable: false,
    elementsAssigned: true,
    value: {
      ...declaration.value,
      length,
    },
  };
}

function consumer(wrapper) {
  if (!['integer', 'real', 'text', 'boolean'].includes(wrapper.returnType)) {
    return;
  }
  const expression = result(wrapper.body?.statements.at(-1));
  if (expression?.kind !== 'Call') {
    return;
  }
  const nested = expression.arguments.filter(
    (arg) => !wrapper.parameters.some((p) => named(arg, p.name))
  );
  if (nested.length === 1) {
    return { expression, argument: nested[0] };
  }
}

function replace(fn, parameters, returnType, statements) {
  return { ...fn, parameters, returnType, body: { ...fn.body, statements } };
}

function consume(expression, argument, value) {
  return node('Return', {
    value: {
      ...expression,
      arguments: expression.arguments.map((arg) =>
        arg === argument ? value : arg
      ),
    },
  });
}

function lower(program, wrapper, producer, expression, call) {
  if (
    !numericArray(producer.returnType) ||
    !producer.body ||
    wrapper.body.statements.length !== 1 ||
    !compatible(producer.parameters, wrapper.parameters) ||
    !forwarded(call, wrapper.parameters)
  ) {
    return;
  }
  const [declaration, ...rest] = producer.body.statements;
  const returned = result(rest.pop());
  const id = temporary(producer);
  if (
    declaration?.type !== producer.returnType ||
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
  const output = { name: declaration.name, type: declaration.type };
  const write = node('Evaluate', {
    expression: {
      ...call,
      type: 'nothing',
      arguments: [...call.arguments, array(id, output.type)],
    },
  });
  return [
    replace(producer, [...producer.parameters, output], 'nothing', rest),
    replace(wrapper, wrapper.parameters, wrapper.returnType, [
      storage,
      write,
      consume(expression, call, array(id, output.type)),
    ]),
  ];
}

function raise(program, wrapper, producer, expression, argument) {
  const [storage, evaluation] = wrapper.body.statements;
  const id = temporary(producer);
  const output = producer.parameters.at(-1);
  if (
    producer.returnType !== 'nothing' ||
    !producer.body ||
    !numericArray(output?.type) ||
    storage.type !== output.type ||
    wrapper.body.statements.length !== 3 ||
    storage.name !== id ||
    !named(argument, id) ||
    !forwarded(evaluation.expression, [
      ...wrapper.parameters,
      { name: id, type: output.type },
    ])
  ) {
    return;
  }
  const parameters = producer.parameters.slice(0, -1);
  if (
    !compatible(parameters, wrapper.parameters) ||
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
    node('Return', { value: array(output.name, output.type) }),
  ];
  return [
    replace(producer, parameters, output.type, statements),
    replace(wrapper, wrapper.parameters, wrapper.returnType, [
      consume(expression, argument, value),
    ]),
  ];
}

// A fresh local reassigned from a same-size transform can reuse its storage.
// No alias may observe the copy. Read every input first, then copy the entire
// result before the function returns.
function replacementSite(wrapper, callee, reading) {
  let site;
  walk(wrapper.body, (n) => {
    const call = reading ? n.expression : n.value;
    if (
      n.kind === (reading ? 'Evaluate' : 'Assignment') &&
      call?.kind === 'Call' &&
      call.callee === callee &&
      call.arguments.length === 1 &&
      call.arguments[0].kind === 'Name' &&
      (reading || n.name === call.arguments[0].name)
    ) {
      site = call;
    }
  });
  return site;
}

function privateStorage(wrapper, binding, reading) {
  if (
    !wrapper.body.statements.some(
      (s) =>
        s.kind === 'Declaration' &&
        s.name === binding &&
        s.value?.kind === 'NewArray'
    )
  ) {
    return false;
  }
  let stores = 0,
    declarations = 0,
    reads = 0,
    accesses = 0;
  walk(wrapper.body, (n) => {
    if (n.kind === 'Assignment' && n.name === binding) {
      stores++;
    }
    if (n.kind === 'Declaration' && n.name === binding) {
      declarations++;
    }
    if (named(n, binding)) {
      reads++;
    }
    if (['Length', 'Index'].includes(n.kind) && named(n.array, binding)) {
      accesses++;
    }
  });
  return (
    declarations === 1 && stores === (reading ? 0 : 1) && reads === accesses + 1
  );
}

function sameLength(statements, input, output) {
  const aliases = new Set();
  for (const n of statements) {
    if (n.kind !== 'Declaration' || n.mutable) {
      return false;
    }
    const value = n.value;
    if (n.name === output) {
      if (value?.kind !== 'NewArray') {
        return false;
      }
      const len = value.length;
      return (
        (len.kind === 'Length' && named(len.array, input)) ||
        (len.kind === 'Name' && aliases.has(len.name))
      );
    }
    if (value?.kind === 'Length' && named(value.array, input)) {
      aliases.add(n.name);
    }
  }
  return false;
}

function copyLoop(input, output, id) {
  const index = { ...name(id), type: 'integer' };
  return node('CountingLoop', {
    variable: id,
    start: { ...number(0), type: 'integer' },
    end: node('Length', { array: array(input), type: 'integer' }),
    body: block([
      node('IndexAssignment', {
        name: input,
        index,
        value: node('Index', { array: array(output), index, type: 'integer' }),
      }),
    ]),
  });
}

function copiesElement(store, input, id) {
  return (
    store?.kind === 'IndexAssignment' &&
    store.name === input &&
    named(store.index, id) &&
    store.value.kind === 'Index' &&
    named(store.value.index, id) &&
    store.value.array.kind === 'Name'
  );
}

function copiedOutput(loop, input, id) {
  const [store, ...more] = loop?.body?.statements ?? [];
  if (
    loop?.kind === 'CountingLoop' &&
    loop.variable === id &&
    !loop.step &&
    loop.start.kind === 'Number' &&
    loop.start.value === 0 &&
    loop.end.kind === 'Length' &&
    named(loop.end.array, input) &&
    !more.length &&
    copiesElement(store, input, id)
  ) {
    return store.value.array.name;
  }
}

function replaceCall(wrapper, call, binding, reading) {
  const body = rewrite(wrapper.body, (n) => {
    if (reading && n.kind === 'Declaration' && n.name === binding) {
      return { ...n, mutable: true };
    }
    if (
      reading &&
      n.kind === 'Evaluate' &&
      n.expression.callee === call.callee
    ) {
      return node('Assignment', { name: binding, operator: '=', value: call });
    }
    if (!reading && n.kind === 'Assignment' && n.name === binding) {
      return node('Evaluate', { expression: { ...call, type: 'nothing' } });
    }
    return n;
  });
  return { ...wrapper, body };
}

function replaceLocal(program, wrapper, producer, reading) {
  const call = replacementSite(wrapper, producer.name, reading);
  if (!call) {
    return;
  }
  const binding = call.arguments[0].name;
  if (!privateStorage(wrapper, binding, reading)) {
    return;
  }
  const input = producer.parameters[0].name;
  const id = `ut-copy-${producer.name}`;
  const statements = [...producer.body.statements];
  const final = statements.pop();
  const returned = result(final);
  const output = reading
    ? copiedOutput(final, input, id)
    : returned?.kind === 'Name' && returned.name;
  if (
    !output ||
    input === output ||
    !sameLength(statements, input, output) ||
    !singleUse(program, producer, block(statements), input) ||
    (!reading && namesOf(program, (s) => s).has(id))
  ) {
    return;
  }
  statements.push(
    reading
      ? node('Return', { value: array(output) })
      : copyLoop(input, output, id)
  );
  return [
    replace(
      producer,
      producer.parameters,
      reading ? 'array' : 'nothing',
      statements
    ),
    replaceCall(wrapper, call, binding, reading),
  ];
}

function adapt(program, reading) {
  const functions = [...program.functions];
  for (const [i, wrapper] of functions.entries()) {
    const { expression, argument } = consumer(wrapper) ?? {};
    if (!expression) {
      continue;
    }
    const second = wrapper.body.statements[1];
    const call = reading
      ? second?.kind === 'Evaluate' && second.expression
      : argument;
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
      expression,
      argument
    );
    if (changes) {
      [functions[j], functions[i]] = changes;
    }
  }
  return adaptLocals(program, functions, reading);
}

function adaptLocals(program, functions, reading) {
  for (const [j, producer] of functions.entries()) {
    if (
      !producer.body ||
      producer.parameters.length !== 1 ||
      producer.parameters[0].type !== 'array' ||
      producer.returnType !== (reading ? 'nothing' : 'array')
    ) {
      continue;
    }
    for (const [i, wrapper] of functions.entries()) {
      if (i === j || !wrapper.body) {
        continue;
      }
      const changes = replaceLocal(program, wrapper, producer, reading);
      if (changes) {
        [functions[j], functions[i]] = changes;
        break;
      }
    }
  }
  return { ...program, functions };
}

export function lowerCArrayResults(program, { to }) {
  return ['c', 'objc'].includes(to) ? adapt(program, false) : program;
}

export function raiseCArrayResults(program, { from } = {}) {
  return from && ['c', 'objc'].includes(splitVersion(from).id)
    ? adapt(program, true)
    : program;
}
