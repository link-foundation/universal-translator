// Lift unary integer lambdas into functions with an explicit immutable
// environment. The environment and its children outlive the creating call.
import lines from '../../../data/runtime/c-closures.json' with { type: 'json' };
import { block, name, node, number, rewrite, walk } from '../meta/tree.js';
import { neutralName } from '../meta/names.js';
import { namesOf } from './real-printing.js';

const signature = 'function<integer;integer>';
const handle = 'source:ut_fn';
const environment = 'ut_fn_env';
const call = (callee, args, type = handle) =>
  node('Call', { callee, arguments: args, type });
const invalid = () => {
  throw new Error('Invalid C closure environment');
};
// The shared prelude contains helpers a particular closure may not need.
const optional = '#ifdef __GNUC__\n__attribute__((unused))\n#endif\n';
const header = (integer, annotate = true) =>
  lines
    .join('\n')
    .replaceAll('$INTEGER$', integer)
    .replaceAll(
      'static inline ',
      annotate ? `${optional}static inline ` : 'static inline '
    );

function supported(program, target) {
  let found = false;
  let valid = true;
  walk(program, (item) => {
    if (item.kind === 'Lambda') {
      found = true;
      valid &&=
        item.type === signature &&
        item.parameters.length === 1 &&
        !item.mutableCaptures?.length &&
        (item.captureTypes ?? []).every(
          (t) => t === 'integer' || t === signature
        );
    } else if (item.kind === 'BlockLambda') {
      valid = false;
    } else if (item.kind === 'Invoke') {
      valid &&= item.target.type === signature && item.arguments.length === 1;
    } else if (item.kind === 'FunctionReference') {
      found ||= target === 'machine';
      valid &&= item.type === signature;
    }
  });
  return (
    found &&
    valid &&
    ![
      ...namesOf(program, (id) =>
        (target === 'machine' ? neutralName(id) : id).replaceAll('-', '_')
      ),
    ].some((id) => (target === 'c' ? id : id.toLowerCase()).startsWith('ut_fn'))
  );
}

function lift(item, functions) {
  const captures = item.captures ?? [];
  const boxed = (i) => item.captureTypes[i] === 'integer';
  const evaluator = `ut_fn_eval${functions.length}`;
  const value = rewrite(item.body, (part) => {
    const i = part.kind === 'Name' ? captures.indexOf(part.name) : -1;
    return i < 0
      ? part
      : call(
          boxed(i) ? 'ut_fn_value' : 'ut_fn_at',
          [name(environment), number(i)],
          boxed(i) ? 'integer' : handle
        );
  });
  functions.push(
    node('Function', {
      name: evaluator,
      parameters: [
        { name: environment, type: handle },
        { name: item.parameters[0], type: 'integer' },
      ],
      returnType: 'integer',
      body: block([node('Return', { value })]),
      comments: [],
      blankAfter: true,
    })
  );
  const values = captures.map((id, i) =>
    boxed(i) ? call('ut_fn_box', [name(id)]) : name(id)
  );
  return call('ut_fn_bind', [
    name(evaluator),
    number(values.length),
    ...values,
  ]);
}

function types(item, from, to) {
  if (item.kind === 'Function') {
    if (from === signature) {
      delete item.type;
    }
    item.parameters = item.parameters.map((p) =>
      p.type === from ? { ...p, type: to } : p
    );
    if (item.returnType === from) {
      item.returnType = to;
    }
  } else if (item.type === from) {
    item.type = to;
  }
  return item;
}

export function lowerCClosures(program, target = 'c') {
  if (!supported(program, target)) {
    return program;
  }
  const functions = [];
  const result = rewrite(program, (item) => {
    if (item.kind === 'Lambda') {
      return lift(item, functions);
    }
    if (item.kind === 'Invoke') {
      return call('ut_fn_apply', [item.target, ...item.arguments], 'integer');
    }
    if (item.kind === 'FunctionReference') {
      return call('ut_fn_named', [name(item.name)]);
    }
    return types(item, signature, handle);
  });
  return {
    ...result,
    functions: [...functions, ...result.functions],
    ...(target === 'c' ? { cClosures: true } : { subprogramClosures: true }),
  };
}

export function closurePrelude(program, syntax) {
  return program.cClosures ? `${header(syntax.types.integer)}\n\n` : '';
}

export function closureSource(source, syntax, start) {
  if (!['c', 'objc'].includes(syntax.id)) {
    return;
  }
  const tail = source.slice(start).trimStart();
  if (!tail.startsWith(lines[0])) {
    return;
  }
  for (const type of ['int', 'long long']) {
    const expected = header(
      type,
      tail.includes('__attribute__((unused))')
    ).replaceAll('\n', tail.includes('\r\n') ? '\r\n' : '\n');
    if (
      tail.startsWith(expected) &&
      /^\r?\n/u.test(tail.slice(expected.length))
    ) {
      return source.length - tail.length + expected.length;
    }
  }
  return invalid();
}

function readSlot(item, slots, used, parameter, spelling) {
  const [env, index] = item.arguments;
  if (
    item.arguments.length !== 2 ||
    env.kind !== 'Name' ||
    env.name !== environment ||
    index.kind !== 'Number'
  ) {
    return invalid();
  }
  let slot = slots[index.value];
  if (!slot || !Number.isInteger(index.value)) {
    return invalid();
  }
  used.add(index.value);
  if (item.callee === 'ut_fn_value') {
    if (
      slot.kind !== 'Call' ||
      slot.callee !== 'ut_fn_box' ||
      slot.arguments.length !== 1
    ) {
      return invalid();
    }
    slot = slot.arguments[0];
  }
  if (slot.kind !== 'Name' || spelling(slot.name) === spelling(parameter)) {
    return invalid();
  }
  return slot;
}

function evaluatorBody(fn) {
  const [env, arg] = fn.parameters;
  const statements = fn.body?.statements;
  if (
    fn.parameters.length !== 2 ||
    env.name !== environment ||
    env.type !== signature ||
    arg.type !== 'integer' ||
    fn.returnType !== 'integer' ||
    statements?.length !== 1 ||
    statements[0].kind !== 'Return' ||
    !statements[0].value
  ) {
    return invalid();
  }
  return { arg, value: statements[0].value };
}

function readLambda(args, evaluators, spelling) {
  const [ref, count, ...slots] = args;
  const fn = evaluators.get(ref?.name);
  if (
    !fn ||
    ref.kind !== 'Name' ||
    count?.kind !== 'Number' ||
    count.value !== slots.length
  ) {
    return invalid();
  }
  evaluators.delete(fn.name);
  const { arg, value } = evaluatorBody(fn);
  const used = new Set();
  const body = rewrite(value, (part) =>
    part.kind === 'Call' && ['ut_fn_value', 'ut_fn_at'].includes(part.callee)
      ? readSlot(part, slots, used, arg.name, spelling)
      : part
  );
  if (used.size !== slots.length) {
    return invalid();
  }
  return node('Lambda', { parameters: [arg.name], body });
}

export function readCClosures(
  tree,
  spelling = (id) => id,
  allowNamedOnly = false
) {
  const decoded = rewrite(tree, (item) => {
    if (item.kind === 'Call') {
      const args = item.arguments;
      if (item.callee === 'ut_fn_apply') {
        if (args.length !== 2) {
          return invalid();
        }
        return node('Invoke', { target: args[0], arguments: [args[1]] });
      }
      if (item.callee === 'ut_fn_named') {
        if (args.length !== 1 || args[0].kind !== 'Name') {
          return invalid();
        }
        return node('FunctionReference', { name: args[0].name });
      }
    }
    return types(item, handle, signature);
  });
  const evaluators = new Map();
  decoded.items = decoded.items.filter((item) => {
    if (item.kind !== 'Function' || !/^ut_fn_eval[0-9]+$/u.test(item.name)) {
      return true;
    }
    if (evaluators.has(item.name)) {
      return invalid();
    }
    evaluators.set(item.name, item);
    return false;
  });
  if (!allowNamedOnly && !evaluators.size) {
    return invalid();
  }
  const result = rewrite(decoded, (item) =>
    item.kind === 'Call' && item.callee === 'ut_fn_bind'
      ? readLambda(item.arguments, evaluators, spelling)
      : item
  );
  if (
    evaluators.size ||
    [...namesOf(result, spelling)].some((id) => id.startsWith('ut_fn'))
  ) {
    return invalid();
  }
  return result;
}
