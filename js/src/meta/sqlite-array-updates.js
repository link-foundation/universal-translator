// Inline a helper that updates its first argument and returns that same
// vector. Each input row owns a fresh copy. The caller must stop using the
// original parameter after binding the alias, so no second view escapes.
import { block, rewrite, walk } from './tree.js';

const reserved = (key) => /^ut(?:array|inline)/u.test(key);
const vector = (v, key) =>
  v?.kind === 'Name' && v.type === 'array' && v.name === key;

// Give each helper a private namespace. Both borrow their parameters
// read-only and the only vector that crosses the call is freshly allocated.
function scoped(fn, inputs, prefix) {
  if (!fn || fn.parameters.length !== inputs.length) {
    return;
  }
  const bindings = new Map();
  for (const [i, param] of fn.parameters.entries()) {
    if (param.type !== 'array' || bindings.has(param.name)) {
      return;
    }
    bindings.set(param.name, inputs[i]);
  }
  const statements = [...fn.body.statements];
  const result = statements.pop();
  if (result?.kind !== 'Return' || !result.value) {
    return;
  }
  let valid = true;
  walk(statements, (v) => {
    const id = v.name ?? v.variable;
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      valid &&= !bindings.has(id);
      bindings.set(id, prefix + bindings.size);
    }
    if (
      ['Print', 'Return', 'ForEach'].includes(v.kind) ||
      (['Assignment', 'IndexAssignment'].includes(v.kind) &&
        fn.parameters.some((p) => p.name === id))
    ) {
      valid = false;
    }
  });
  const body = rewrite(fn.body, (v) => {
    const id = v.name ?? v.variable;
    valid &&= v.kind !== 'Call' && (!id || bindings.has(id));
    return id ? { ...v, [v.name ? 'name' : 'variable']: bindings.get(id) } : v;
  });
  return valid ? body.statements : undefined;
}

function nestedCalls(fn, keys) {
  const [ret] = fn.body.statements;
  const call = ret?.value;
  if (
    fn.body.statements.length !== 1 ||
    ret.kind !== 'Return' ||
    call?.kind !== 'Call' ||
    call.arguments.length !== 2
  ) {
    return;
  }
  const [first, nested] = call.arguments;
  if (
    !vector(first, keys[0]) ||
    nested.kind !== 'Call' ||
    nested.arguments.length !== 2 ||
    !nested.arguments.every((a, i) => vector(a, keys[i]))
  ) {
    return;
  }
  return { build: nested.callee, consume: call.callee };
}

function freshArray(build, keys) {
  const items = scoped(build, keys, 'utproducer');
  const result = items?.pop()?.value;
  const init = items?.[0];
  if (
    init?.kind !== 'Declaration' ||
    init.value.kind !== 'NewArray' ||
    !vector(result, init.name)
  ) {
    return;
  }
  return { items, key: init.name };
}

// Fuse a wrapper returning consume(a, build(a, b)). Preserve the argument
// order and leave index bounds and work limits to the ordinary flow planner.
export function composeArrays(fn, helpers) {
  const keys = fn.parameters.map((p) => p.name);
  const calls = nestedCalls(fn, keys);
  const build = helpers.get(calls?.build);
  const consume = helpers.get(calls?.consume);
  if (
    fn.returnType !== 'text' ||
    consume?.returnType !== 'text' ||
    build?.returnType !== 'array' ||
    keys.length !== 2 ||
    new Set(keys).size !== 2 ||
    fn.parameters.some((p) => p.type !== 'array')
  ) {
    return;
  }
  const source = freshArray(build, keys);
  if (source) {
    const tail = scoped(consume, [keys[0], source.key], 'utconsumer');
    return tail && { ...fn, body: block([...source.items, ...tail]) };
  }
}

function updateBody(helper) {
  const [array, ...scalars] = helper.parameters;
  const params = new Set(helper.parameters.map((p) => p.name));
  const items = [...helper.body.statements];
  const result = items.pop();
  if (
    array?.type !== 'array' ||
    params.size !== helper.parameters.length ||
    [...params].some(reserved) ||
    scalars.some((p) => p.type !== 'integer') ||
    result?.kind !== 'Return' ||
    !vector(result.value, array.name)
  ) {
    return;
  }
  const locals = new Set();
  let count = 0;
  let valid = true;
  walk(items, (v) => {
    count++;
    const id = v.name ?? v.variable;
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      valid &&= !params.has(id) && !locals.has(id) && !reserved(id);
      locals.add(id);
    }
    if (
      ['Print', 'Return', 'Call', 'LoopControl', 'ForEach'].includes(v.kind) ||
      (v.kind === 'Declaration' && v.type !== 'integer') ||
      (v.kind === 'Assignment' && params.has(id)) ||
      (v.kind === 'IndexAssignment' && id !== array.name)
    ) {
      valid = false;
    }
  });
  walk(items, (v) => {
    if (v.name && !locals.has(v.name) && !params.has(v.name)) {
      valid = false;
    }
  });
  return valid ? { items, count, array, scalars } : undefined;
}

function caller(fn, key) {
  const [alias, ...items] = fn.body.statements;
  if (
    alias?.kind !== 'Declaration' ||
    alias.type !== 'array' ||
    !alias.mutable ||
    reserved(alias.name) ||
    !vector(alias.value, key) ||
    fn.parameters.filter((p) => p.type === 'array').length !== 1 ||
    fn.parameters.some((p) => reserved(p.name) || p.name === alias.name)
  ) {
    return;
  }
  let valid = true;
  let calls = 0;
  const body = rewrite(block(items), (v) => {
    const id = v.name ?? v.variable;
    if (
      id === key ||
      reserved(id) ||
      v.kind === 'ForEach' ||
      (v.kind === 'Declaration' && v.type === 'array') ||
      (id === alias.name &&
        !['Name', 'IndexAssignment', 'Assignment'].includes(v.kind)) ||
      (id === alias.name && v.kind === 'Assignment' && v.value.kind !== 'Call')
    ) {
      valid = false;
    }
    if (v.kind === 'Call') {
      calls++;
    }
    return v.name === alias.name ? { ...v, name: key } : v;
  });
  return valid && calls ? { body, calls } : undefined;
}

export function inlineArrayUpdates(fn, helper, key, integer) {
  const source = caller(fn, key);
  const update = updateBody(helper);
  if (!source || !update || source.calls * update.count > 256) {
    return;
  }
  const { array, items, scalars } = update;
  let calls = 0;
  function expand(s) {
    if (s.kind !== 'Assignment' || s.name !== key) {
      const copy = { ...s };
      for (const field of ['then', 'otherwise', 'body']) {
        if (copy[field]?.kind === 'Block') {
          copy[field] = block(copy[field].statements.flatMap(expand));
        }
      }
      return [copy];
    }
    const call = s.value;
    if (
      s.operator !== '=' ||
      call.kind !== 'Call' ||
      call.callee !== helper.name ||
      call.type !== 'array' ||
      !vector(call.arguments[0], key) ||
      call.arguments.length !== helper.parameters.length ||
      !call.arguments.slice(1).every(integer)
    ) {
      return [s];
    }
    const prefix = `utinline${calls++}x`;
    const args = new Map(
      scalars.map((p, i) => [p.name, call.arguments[i + 1]])
    );
    return rewrite(items, (v) => {
      if (v.kind === 'Name' && args.has(v.name)) {
        return args.get(v.name);
      }
      if (v.name) {
        return { ...v, name: v.name === array.name ? key : prefix + v.name };
      }
      return v.variable ? { ...v, variable: prefix + v.variable } : v;
    });
  }
  const body = block(source.body.statements.flatMap(expand));
  return calls === source.calls ? { ...fn, body } : undefined;
}

// A scalar helper returning a fresh vector can be expanded at the point
// of an eager declaration. Copy the argument once and rename each local
// per call site, including the locals of helpers called inside a loop.
export function vectorResults(fn, helpers) {
  let valid = true;
  let calls = 0;
  const used = new Set();
  walk(fn, (v) => {
    valid &&= !(v.name ?? v.variable)?.startsWith('utresultcall');
  });
  function expand(item) {
    const call = item.value;
    if (
      item.kind !== 'Declaration' ||
      item.type !== 'array' ||
      call.kind !== 'Call'
    ) {
      return [item];
    }
    const helper = helpers.get(call.callee);
    if (
      !helper ||
      helper.returnType !== 'array' ||
      helper.parameters.length !== 1 ||
      helper.parameters[0].type !== 'integer' ||
      call.arguments.length !== 1 ||
      call.arguments[0].type !== 'integer' ||
      ++calls > 8
    ) {
      valid = false;
      return [item];
    }
    used.add(helper.name);
    const prefix = `utresultcall${calls}x`;
    const parameter = helper.parameters[0].name;
    const body = rewrite(helper.body, (v) => {
      if (['LoopControl', 'Print', 'ForEach'].includes(v.kind)) {
        valid = false;
      }
      if (v.name) {
        return { ...v, name: prefix + v.name };
      }
      return v.variable ? { ...v, variable: prefix + v.variable } : v;
    });
    const result = body.statements.pop();
    if (result?.kind !== 'Return' || result.value?.kind !== 'ArrayLiteral') {
      valid = false;
      return [item];
    }
    walk(body, (v) => {
      valid &&= v.kind !== 'Return';
    });
    return [
      {
        ...item,
        name: prefix + parameter,
        type: 'integer',
        mutable: true,
        value: call.arguments[0],
      },
      ...inline(body).statements,
      { ...item, value: result.value },
    ];
  }
  function inline(body) {
    return rewrite(body, (v) =>
      v.kind === 'Block' ? block(v.statements.flatMap(expand)) : v
    );
  }
  const body = inline(fn.body);
  return valid && used.size === helpers.size ? { ...fn, body } : undefined;
}
