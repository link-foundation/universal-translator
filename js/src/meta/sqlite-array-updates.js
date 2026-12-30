// Inline a helper that updates its first argument and returns that same
// vector. Each input row owns a fresh copy. The caller must stop using the
// original parameter after binding the alias, so no second view escapes.
import { block, rewrite, walk } from './tree.js';

const reserved = (key) => /^ut(?:array|inline)/u.test(key);
const vector = (v, key) =>
  v?.kind === 'Name' && v.type === 'array' && v.name === key;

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
