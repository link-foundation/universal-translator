// Targets without a runtime function representation can still call named
// actions directly. Keep the calls and loops intact so all dynamic arguments
// are evaluated in source order, exactly once.
import {
  functionSignature,
  functionType,
  onlyFunctionArguments,
} from './callables.js';
import { rewrite, walk } from './tree.js';

const targets = new Set([
  'bash',
  'gml',
  'agda',
  'blood',
  'crystal',
  'elixir',
  'kova',
  'rattle',
  'objc',
  'fortran',
  'nasm',
  'gas',
  'arm64',
  'cil',
  'jvm',
  'llvm',
  'wat',
]);
const dynamic = (p) => !functionSignature(p.type);

function consumerOf(fn) {
  const actions = fn.parameters.filter((p) => !dynamic(p));
  if (
    fn.annotations?.length ||
    fn.parameters.some((p) =>
      Object.keys(p).some((key) => !['name', 'type', 'kind'].includes(key))
    ) ||
    !actions.length
  ) {
    return;
  }
  const names = new Map(actions.map((p) => [p.name, p.type]));
  let valid = true;
  let size = 0;
  let uses = 0;
  let invokes = 0;
  walk(fn.body, (part) => {
    size++;
    if (part.kind === 'Invoke') {
      invokes++;
      const signature = functionSignature(names.get(part.target.name));
      valid &&= signature?.parameters.length === part.arguments.length;
    }
    if (names.has(part.name)) {
      uses++;
      valid &&= part.kind === 'Name' && part.type === names.get(part.name);
    }
    valid &&= !names.has(part.variable) && !names.has(part.callee);
  });
  if (valid && uses === invokes) {
    return { fn, actions, size, copies: new Map() };
  }
}

function symbols(program) {
  const names = new Set();
  const locals = new Set();
  let references = 0;
  walk(program, (part) => {
    names.add(part.name).add(part.callee).add(part.variable);
    if (part.kind === 'Function') {
      for (const p of part.parameters) {
        names.add(p.name);
        locals.add(p.name);
      }
    }
    if (
      ['Declaration', 'Assignment', 'AssignmentExpression'].includes(part.kind)
    ) {
      locals.add(part.name);
    }
    locals.add(part.variable);
    if (part.kind === 'FunctionReference') {
      references++;
    }
  });
  return { names, locals, references };
}

function consumersOf(program, target) {
  const consumers = new Map();
  for (const fn of program.functions) {
    if (
      fn.kind !== 'Function' ||
      new Set(fn.parameters.map((p) => p.name)).size !== fn.parameters.length
    ) {
      return;
    }
    const consumer = consumerOf(fn);
    if (consumer) {
      consumers.set(fn.name, consumer);
    } else if (fn.parameters.some((p) => functionSignature(p.type))) {
      return;
    }
  }
  // Preserve the native unary integer callback path where it exists.
  if (
    target !== 'objc' &&
    [...consumers.values()].every(({ actions }) =>
      actions.every((p) => p.type === 'function<integer;integer>')
    )
  ) {
    return;
  }
  // An ordinary helper may dispatch to several named actions. A consumer
  // calling another consumer would need a second specialization pass.
  let valid = consumers.size > 0;
  for (const { fn } of consumers.values()) {
    walk(fn.body, (part) => {
      valid &&= !consumers.has(part.callee);
    });
  }
  return valid ? consumers : undefined;
}

// Rust walks object fields in key order. Allocate the same names even if
// two different branches of a conditional bind different actions.
function callsIn(value, visit) {
  if (Array.isArray(value)) {
    for (const part of value) {
      callsIn(part, visit);
    }
  } else if (value?.kind) {
    for (const key of Object.keys(value).sort()) {
      callsIn(value[key], visit);
    }
    visit(value);
  }
}

function boundNames(item, consumer) {
  return item.arguments
    .filter((_, i) => !dynamic(consumer.fn.parameters[i]))
    .map((arg) => arg.name);
}

function bindCalls(program, consumers) {
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  const { names, locals, references } = symbols(program);
  let serial = 0;
  let budget = 65536;
  let bound = 0;
  let valid = functions.size === program.functions.length;
  const callers = program.functions.filter((fn) => !consumers.has(fn.name));
  callsIn([program.main, ...callers], (item) => {
    valid &&= item.kind !== 'Invoke';
    const consumer = consumers.get(item.callee);
    if (!valid || !consumer) {
      return;
    }
    if (
      item.kind !== 'Call' ||
      item.arguments.length !== consumer.fn.parameters.length
    ) {
      valid = false;
      return;
    }
    const values = boundNames(item, consumer);
    valid &&=
      item.arguments.every(
        (arg, i) =>
          dynamic(consumer.fn.parameters[i]) || arg.kind === 'FunctionReference'
      ) &&
      values.every((name, i) => {
        const fn = functions.get(name);
        return (
          fn &&
          functionType(
            fn.parameters.map((p) => p.type),
            fn.returnType
          ) === consumer.actions[i].type &&
          !locals.has(name)
        );
      });
    bound += values.length;
    const key = JSON.stringify(values);
    if (!consumer.copies.has(key)) {
      const name = `bound-action${++serial}`;
      budget -= consumer.size;
      valid &&= !names.has(name) && serial <= 64 && budget >= 0;
      consumer.copies.set(key, { name, values });
    }
  });
  return (
    valid &&
    bound === references &&
    [...consumers.values()].every((c) => c.copies.size)
  );
}

function specialize(consumer, { name, values }) {
  const { fn, actions } = consumer;
  const bindings = new Map(actions.map((p, i) => [p.name, values[i]]));
  const body = rewrite(fn.body, (item) => {
    if (item.kind !== 'Invoke') {
      return item;
    }
    const { target, ...rest } = item;
    return { ...rest, kind: 'Call', callee: bindings.get(target.name) };
  });
  return { ...fn, name, parameters: fn.parameters.filter(dynamic), body };
}

export function lowerNamedActions(program, target) {
  if (
    !targets.has(target) ||
    program.kind !== 'Program' ||
    !program.main ||
    !program.functions?.length ||
    program.imports?.length ||
    program.definitions?.length ||
    program.mainParameters?.length ||
    !onlyFunctionArguments(program, false)
  ) {
    return program;
  }
  const consumers = consumersOf(program, target);
  if (!consumers || !bindCalls(program, consumers)) {
    return program;
  }
  const bind = (item) => {
    const consumer = consumers.get(item.callee);
    if (!consumer) {
      return item;
    }
    const key = JSON.stringify(boundNames(item, consumer));
    const args = item.arguments.filter((_, i) =>
      dynamic(consumer.fn.parameters[i])
    );
    return { ...item, callee: consumer.copies.get(key).name, arguments: args };
  };
  const functions = program.functions.flatMap((fn) => {
    const consumer = consumers.get(fn.name);
    return consumer
      ? [...consumer.copies.values()].map((copy) => specialize(consumer, copy))
      : [rewrite(fn, bind)];
  });
  return { ...program, functions, main: rewrite(program.main, bind) };
}
