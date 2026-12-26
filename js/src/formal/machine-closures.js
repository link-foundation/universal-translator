// A closure is a map handle. The tag selects a direct call and numbered
// fields retain the captured words, including handles of other closures.
import {
  block,
  name,
  node,
  number,
  rewrite,
  sameMeaning,
  text,
  walk,
} from '../meta/tree.js';
import { renameDeclared } from './names.js';
import { lowerCClosures, readCClosures } from './c-closures.js';

const env = 'ut_fn_env';
const apply = 'ut_fn_apply';
const arg = 'ut_fn_arg';
const make = (i) => `ut_fn_make${i}`;
const evaluator = (id) => /^ut_fn_eval[0-9]+$/u.test(id);
const call = (callee, args) =>
  node('Call', { callee, arguments: args, type: 'integer' });
const result = (value) => node('Return', { value });
const helper = (id, params, statements) =>
  node('Function', {
    name: id,
    parameters: params.map((p) => ({ name: p, type: 'integer' })),
    body: block(statements),
    returnType: 'integer',
    comments: [],
  });
const map = (operation, args, type) =>
  node('CollectionCall', { operation, arguments: args, type });
const field = (key) => [
  { ...name(env), type: 'map' },
  { ...text(key), type: 'text' },
];
const get = (key) => map('map-get', field(key), 'integer');
const set = (key, value) =>
  node('Evaluate', {
    expression: map(
      'map-set',
      [...field(key), { ...value, type: 'integer' }],
      'nothing'
    ),
  });

function constructorFor(index, count) {
  const params = Array.from({ length: count }, (_, i) => `ut_fn_slot${i}`);
  return helper(make(index), params, [
    node('Declaration', {
      name: env,
      type: 'map',
      value: map('map-create', [], 'map'),
      mutable: false,
    }),
    set('tag', number(index)),
    ...params.map((p, i) => set(String(i), name(p))),
    result(name(env)),
  ]);
}

function dispatch(ids) {
  const branches = ids.map((id, i) =>
    node('If', {
      condition: node('Binary', {
        operator: 'equal',
        left: get('tag'),
        right: number(i),
        type: 'boolean',
      }),
      then: block([
        result(call(id, evaluator(id) ? [name(env), name(arg)] : [name(arg)])),
      ]),
    })
  );
  return helper(apply, [env, arg], [...branches, result(number(0))]);
}

function erase(item) {
  if (item.type === 'source:ut_fn') {
    item.type = 'integer';
  }
  if (item.kind === 'Function') {
    item.parameters = item.parameters.map((p) => erase({ ...p }));
    if (item.returnType === 'source:ut_fn') {
      item.returnType = 'integer';
    }
  }
  return item;
}

export function lowerMachineClosures(program, formal = false) {
  const lowered = lowerCClosures(program, 'machine');
  if (lowered === program) {
    return program;
  }
  const slots = new Map();
  walk(lowered, (item) => {
    if (
      item.kind === 'Call' &&
      ['ut_fn_bind', 'ut_fn_named'].includes(item.callee)
    ) {
      slots.set(
        item.arguments[0].name,
        item.arguments.length === 1 ? 0 : item.arguments[1].value
      );
    }
  });
  const ids = lowered.functions
    .map((f) => f.name)
    .filter((id) => slots.has(id));
  const rewritten = rewrite(lowered, (item) => {
    if (item.kind === 'Call') {
      const args = item.arguments;
      switch (item.callee) {
        case 'ut_fn_value':
        case 'ut_fn_at':
          return get(String(args[1].value));
        case 'ut_fn_box':
          return args[0];
        case 'ut_fn_named':
        case 'ut_fn_bind':
          return call(make(ids.indexOf(args[0].name)), args.slice(2));
        default:
          break;
      }
    }
    return erase(item);
  });
  delete rewritten.subprogramClosures;
  rewritten.functions.unshift(
    dispatch(ids),
    ...ids.map((id, i) => constructorFor(i, slots.get(id)))
  );
  return formal
    ? renameDeclared(rewritten, (id) =>
        id.startsWith('ut_fn_') ? id.replaceAll('_', '-') : id
      )
    : rewritten;
}

function invalid() {
  throw new Error('Invalid machine closure environment');
}
function reserved(id) {
  return id?.startsWith('ut-fn-') ? id.replaceAll('-', '_') : id;
}
function normalize(item) {
  if (item.name) {
    item.name = reserved(item.name);
  }
  if (item.callee) {
    item.callee = reserved(item.callee);
  }
  if (item.kind === 'Function') {
    item.parameters = item.parameters.map((p) => normalize({ ...p }));
  }
  return item;
}

function restoreSlot(item) {
  if (item.kind !== 'CollectionCall' || item.arguments[0]?.name !== env) {
    return item;
  }
  const key = item.arguments[1]?.value;
  if (
    typeof key !== 'string' ||
    !/^(?:0|[1-9]\d*)$/u.test(key) ||
    !sameMeaning(item, get(key))
  ) {
    return invalid();
  }
  return call('ut_fn_value', [name(env), number(Number(key))]);
}

export function readMachineClosures(program) {
  if (
    reserved(program.functions[0]?.name) !== apply ||
    reserved(program.functions[1]?.name) !== make(0)
  ) {
    return program;
  }
  const normalized = rewrite(program, normalize);
  const [dispatcher, ...rest] = normalized.functions;
  const ids = dispatcher.body.statements
    .slice(0, -1)
    .map((branch) => branch.then?.statements[0]?.value?.callee);
  const functions = rest.slice(ids.length);
  const available = new Set(functions.map((f) => f.name));
  if (
    !ids.length ||
    ids.some((id) => !available.delete(id)) ||
    !sameMeaning(dispatcher, dispatch(ids))
  ) {
    return invalid();
  }
  // Check the complete dispatch and constructor bodies before removing them.
  const constructors = new Map();
  for (const [i, id] of ids.entries()) {
    const count = rest[i].parameters.length;
    if (
      (count && !evaluator(id)) ||
      !sameMeaning(rest[i], constructorFor(i, count))
    ) {
      return invalid();
    }
    constructors.set(make(i), { id, count });
  }
  const items = rewrite([...functions, normalized.main], (item) => {
    if (item.kind === 'Function') {
      if (evaluator(item.name)) {
        if (!item.parameters.length) {
          return invalid();
        }
        item.parameters[0].type = 'source:ut_fn';
      } else {
        // Infer which machine words were callable parameters and results.
        for (const p of item.parameters) {
          if (['integer', 'map'].includes(p.type)) {
            delete p.type;
          }
        }
        if (['integer', 'map'].includes(item.returnType)) {
          delete item.returnType;
        }
      }
    }
    if (item.type === 'map') {
      delete item.type;
    }
    if (item.kind !== 'Call' || !constructors.has(item.callee)) {
      return restoreSlot(item);
    }
    const { id, count } = constructors.get(item.callee);
    if (item.arguments.length !== count) {
      return invalid();
    }
    if (!evaluator(id)) {
      return call('ut_fn_named', [name(id)]);
    }
    return call('ut_fn_bind', [
      name(id),
      number(count),
      ...item.arguments.map((a) => call('ut_fn_box', [a])),
    ]);
  });
  const decoded = readCClosures(
    node('Program', { items }),
    undefined,
    true
  ).items;
  return { ...program, functions: decoded.slice(0, -1), main: decoded.at(-1) };
}
