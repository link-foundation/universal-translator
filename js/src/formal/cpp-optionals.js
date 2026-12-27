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
  if (
    !item.cppTemplateType ||
    item.mutable ||
    item.cppFileOrder !== undefined
  ) {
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

function binding(item) {
  const type = optionalType(item);
  if (!type) {
    return;
  }
  const { unsigned, nested } = type;
  const { value } = item;
  let args = value ? [value] : [];
  if (value?.kind === 'CppDirectInitializer') {
    args = value.arguments;
  } else if (value?.kind === 'CppInitializerList') {
    args = value.elements;
  }
  if (
    args.length === 0 ||
    (args.length === 1 &&
      args[0].kind === 'Name' &&
      args[0].name === 'std::nullopt')
  ) {
    return { unsigned, nested };
  }
  if (!nested && args.length === 1 && literal(args[0], unsigned)) {
    return { unsigned, nested, value: args[0] };
  }
}

function member(item, env) {
  if (item.kind !== 'Call') {
    return;
  }
  const [id, operation, ...rest] = item.callee.split('.');
  const entry = env.get(id);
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
  if (literal(item)) {
    return item;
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

function statement(item, env) {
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

function lowerBlock(block, env, main = false) {
  if (block.kind !== 'Block') {
    return;
  }
  const statements = [];
  for (const item of block.statements) {
    if (main && item.kind === 'Declaration') {
      const entry = binding(item);
      if (!entry || env.has(item.name)) {
        return;
      }
      env.set(item.name, entry);
      if (entry.value) {
        const scalar = { ...item, type: 'integer', value: entry.value };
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
        (s) => s.kind !== 'Declaration' || env.get(s.name).read
      ),
    },
    block
  );
}

// Restrict the proof to a closed main with immutable local optionals.
// Validate every branch, including unreachable code, before committing.
export function lowerCppOptionals(program, to) {
  if (
    to === 'cpp' ||
    !program.imports?.includes('#include <optional>') ||
    program.functions?.length ||
    program.mainParameters?.length ||
    !program.main?.statements
  ) {
    return program;
  }
  const env = new Map();
  const main = lowerBlock(program.main, env, true);
  if (
    !main ||
    !env.size ||
    [...env.values()].some((entry) => !entry.observed)
  ) {
    return program;
  }
  return inheritOrigin({ ...program, main }, program);
}
