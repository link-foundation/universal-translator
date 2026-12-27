import { node } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// Every supported int representation can carry these integer literals.
// In particular, assigning a negative literal to unsigned would wrap.
function literal(value, unsigned = false) {
  return (
    value?.kind === 'Number' &&
    value.type === 'integer' &&
    Number.isInteger(value.value) &&
    Math.abs(value.value) <= 32767 &&
    (!unsigned || value.value >= 0)
  );
}

function optionalType(item) {
  if (!item.cppTemplateType) {
    return;
  }
  const type = item.type.replace(' >>', ' > >');
  const match =
    /^source:(?:const )?std :: optional < (std :: optional < )?(int|unsigned|unsigned int) >( >)?$/u.exec(
      type
    );
  if (match && Boolean(match[1]) === Boolean(match[3])) {
    return { unsigned: match[2] !== 'int', nested: Boolean(match[1]) };
  }
}

// Only copy values with the exact scalar type. A wider integer or an
// unsigned conversion could change the payload of an optional<int>.
function scalarType(item) {
  const spelling = item.cppType?.replace('source:const ', 'source:');
  if (item.type === 'integer' && (!spelling || spelling === 'source:int')) {
    return 'integer';
  }
  if (
    item.type === 'text' &&
    (!spelling || spelling === 'source:std :: string')
  ) {
    return 'text';
  }
}

function scalar(item, env) {
  if (literal(item)) {
    return 'integer';
  }
  if (item.kind === 'Text' && !item.value.includes('\0')) {
    return 'text';
  }
  if (item.kind === 'Name') {
    return env.scalars.get(item.name);
  }
}

function initializer(item) {
  const { value } = item;
  if (value?.kind === 'CppDirectInitializer') {
    return value.arguments;
  }
  if (value?.kind === 'CppInitializerList') {
    return value.elements;
  }
  return value ? [value] : [];
}

function binding(item, args, env) {
  const type = optionalType(item);
  if (!type) {
    return;
  }
  const { unsigned, nested } = type;
  if (
    args.length === 0 ||
    (args.length === 1 &&
      args[0].kind === 'Name' &&
      args[0].name === 'std::nullopt')
  ) {
    return { unsigned, nested };
  }
  if (
    !nested &&
    args.length === 1 &&
    (unsigned ? literal(args[0], true) : scalar(args[0], env) === 'integer')
  ) {
    return { unsigned, nested, value: args[0] };
  }
}

function member(item, env) {
  if (item.kind !== 'Call') {
    return;
  }
  const [id, operation, ...rest] = item.callee.split('.');
  const entry = env.optionals.get(id);
  if (entry && rest.length === 0) {
    return { id, operation, entry };
  }
}

function guard(condition, env) {
  const negate = condition.kind === 'Unary' && condition.operator === 'not';
  const call = negate ? condition.operand : condition;
  const access = member(call, env);
  if (access?.operation !== 'has_value' || call.arguments.length) {
    return;
  }
  access.entry.observed = true;
  return inheritOrigin(
    node('Boolean', {
      type: 'boolean',
      value: Boolean(access.entry.value) !== negate,
    }),
    condition
  );
}

function read(item, env) {
  if (scalar(item, env)) {
    return item;
  }
  if (item.kind === 'Interpolation') {
    const parts = item.parts.map((part) => read(part, env));
    return parts.every(Boolean) && inheritOrigin({ ...item, parts }, item);
  }
  const access = member(item, env);
  if (!access || access.entry.nested) {
    return;
  }
  const { entry, id, operation } = access;
  const args = item.arguments;
  // value_or evaluates its argument even on a hit. Never erase an effect.
  if (
    operation === 'value_or' &&
    args.length === 1 &&
    literal(args[0], entry.unsigned)
  ) {
    entry.observed = true;
    if (!entry.value) {
      return args[0];
    }
  } else if (operation !== 'value' || args.length || !entry.value) {
    return;
  }
  entry.observed = true;
  entry.read = true;
  return inheritOrigin(node('Name', { name: id, type: 'integer' }), item);
}

function directCall(call, env) {
  const fn = env.functions.get(call.callee);
  return (
    call.kind === 'Call' &&
    fn &&
    !env.scalars.has(call.callee) &&
    !env.optionals.has(call.callee) &&
    fn.parameters.length === call.arguments.length &&
    fn.parameters.every((p, i) => p.type === scalar(call.arguments[i], env))
  );
}

function statement(item, env) {
  if (item.kind === 'Evaluate' && directCall(item.expression, env)) {
    return item;
  }
  if (['Blank', 'Comment'].includes(item.kind)) {
    return item;
  }
  if (item.kind === 'Print') {
    const value = read(item.value, env);
    return value && inheritOrigin({ ...item, value }, item);
  }
  if (item.kind === 'If') {
    const condition = guard(item.condition, env);
    const then = lowerBlock(item.then, env);
    const otherwise = item.otherwise && lowerBlock(item.otherwise, env);
    if (condition && then && (!item.otherwise || otherwise)) {
      return inheritOrigin(
        { ...item, condition, then, ...(otherwise && { otherwise }) },
        item
      );
    }
  }
}

function declare(item, env) {
  if (
    item.mutable ||
    item.cppFileOrder !== undefined ||
    env.optionals.has(item.name) ||
    env.scalars.has(item.name)
  ) {
    return;
  }
  const args = initializer(item);
  const type = scalarType(item);
  // Copy initialization can erase the original integer width and sign.
  // Only a small nonnegative literal is safe for all those spellings.
  if (type === 'integer' && !item.cppType && !literal(args[0], true)) {
    return;
  }
  if (type && args.length === 1 && scalar(args[0], env) === type) {
    env.scalars.set(item.name, type);
    return { type, value: args[0] };
  }
  const entry = binding(item, args, env);
  if (entry) {
    env.optionals.set(item.name, entry);
    return { type: 'integer', value: entry.value };
  }
}

function lowerBlock(block, env, root = false) {
  if (block.kind !== 'Block') {
    return;
  }
  const statements = [];
  for (const item of block.statements) {
    if (root && item.kind === 'Declaration') {
      const entry = declare(item, env);
      if (!entry) {
        return;
      }
      if (entry.value) {
        const scalar = { ...item, ...entry };
        delete scalar.cppType;
        delete scalar.cppTemplateType;
        statements.push(inheritOrigin(scalar, item));
      }
    } else {
      const next = statement(item, env);
      if (!next) {
        return;
      }
      statements.push(next);
    }
  }
  return inheritOrigin(
    {
      ...block,
      statements: statements.filter(
        (s) =>
          s.kind !== 'Declaration' ||
          !env.optionals.has(s.name) ||
          env.optionals.get(s.name).read
      ),
    },
    block
  );
}

function lowerScope(block, parameters, functions) {
  const scalars = new Map();
  for (const parameter of parameters) {
    const type = scalarType(parameter);
    if (!type || scalars.has(parameter.name)) {
      return;
    }
    scalars.set(parameter.name, type);
  }
  const optionals = new Map();
  const body = lowerBlock(block, { scalars, optionals, functions }, true);
  if (body && [...optionals.values()].every((entry) => entry.observed)) {
    return { body, count: optionals.size };
  }
}

function signatures(definitions = []) {
  const functions = new Map();
  for (const fn of definitions) {
    if (fn.returnType !== 'nothing' || !fn.body || functions.has(fn.name)) {
      return;
    }
    functions.set(fn.name, fn);
  }
  return functions;
}

// Prove each scope independently, then commit only if every path is safe.
export function lowerCppOptionals(program, to) {
  if (
    to === 'cpp' ||
    !program.imports?.includes('#include <optional>') ||
    program.mainParameters?.length ||
    !program.main?.statements
  ) {
    return program;
  }
  const functions = signatures(program.functions);
  if (!functions) {
    return program;
  }
  const main = lowerScope(program.main, [], functions);
  if (!main) {
    return program;
  }
  const lowered = [];
  let count = main.count;
  for (const fn of functions.values()) {
    const scope = lowerScope(fn.body, fn.parameters, functions);
    if (!scope) {
      return program;
    }
    count += scope.count;
    lowered.push(inheritOrigin({ ...fn, body: scope.body }, fn));
  }
  return count
    ? inheritOrigin(
        { ...program, main: main.body, functions: lowered },
        program
      )
    : program;
}
