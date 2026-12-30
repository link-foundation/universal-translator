import { id } from './recipe-signatures.mjs';

// A factory whose only statement returns a lambda can capture other known
// functions by value. Give each instantiation its own procedure so that a
// composed callback can itself be captured. Keep the invocation's arguments
// in the call, including effects and arguments the body reads more than once.
function specializeClosures(rows, fresh) {
  const factories = new Map();
  const bindings = new Map();
  const procedures = [];
  const program = [];
  const unsupported = () => {
    throw new Error('Unsupported dynamic callback capture');
  };
  function resolve(term, scope) {
    const [kind, a] = term;
    if (kind === 'function-reference') {
      return a.name;
    }
    if (kind === 'name') {
      return scope.get(a) ?? unsupported();
    }
    if (kind !== 'call') {
      return unsupported();
    }
    const factory = factories.get(id(a.callee));
    if (!factory || a.arguments[1].length !== factory.params.length) {
      return unsupported();
    }
    const local = new Map();
    factory.params.forEach((p, i) => {
      local.set(id(p), resolve(a.arguments[1][i], scope));
    });
    const params = factory.lambda.parameters[1].map((p) => {
      const name = fresh();
      local.set(id(p), name);
      return name;
    });
    const value = rewrite(factory.lambda.body, local);
    const name = fresh();
    procedures.push(
      [0, 'function', { name, parameters: ['params', params] }],
      [1, 'return-value', { value }]
    );
    return name;
  }
  function rewrite(term, scope) {
    if (Array.isArray(term)) {
      const [key, a] = term;
      if (key === 'invoke' || key === 'invoke-without-arguments') {
        const callee = resolve(a.target, scope);
        return a.arguments
          ? ['call', { callee, arguments: rewrite(a.arguments, scope) }]
          : ['call-without-arguments', { callee }];
      }
      if (key === 'name' && scope.has(a)) {
        return scope.get(a);
      }
      if (key === 'lambda' || key === 'function-reference') {
        return unsupported();
      }
      return term.map((item) => rewrite(item, scope));
    }
    if (term && typeof term === 'object') {
      return Object.fromEntries(
        Object.entries(term).map(([key, item]) => [key, rewrite(item, scope)])
      );
    }
    return term;
  }
  for (let i = 0; i < rows.length; i++) {
    const [depth, key, a] = rows[i];
    const next = rows[i + 1];
    if (
      key === 'function' &&
      next?.[1] === 'return-value' &&
      next[2].value[0] === 'lambda' &&
      !rows[i + 2]?.[0]
    ) {
      factories.set(id(a.name), {
        params: a.parameters[1],
        lambda: next[2].value[1],
      });
      i++;
    } else if (
      !depth &&
      key === 'declare' &&
      a.value[0] === 'call' &&
      factories.has(a.value[1].callee[1])
    ) {
      bindings.set(id(a.name), resolve(a.value, bindings));
    } else {
      if (key === 'assign' && bindings.has(id(a.name))) {
        return unsupported();
      }
      program.push(rewrite(rows[i], bindings));
    }
  }
  return [...procedures, ...program];
}

// Named functions can be represented by their identity alone. Pass a
// numeric tag and dispatch through an ordinary typed procedure for each
// callback parameter. Its arguments, including nested calls, evaluate once.
export function lowerCallbacks(rows, { inputs, type, lifted }) {
  // scopedRows uses var names for all local bindings.
  let serial = 0;
  const fresh = () => ['name', `pos${serial++}`];
  if (lifted) {
    return specializeClosures(rows, fresh);
  }
  const tags = new Map();
  const dispatch = new Map();
  const single = new Map();
  const procedures = [];
  for (const [slot, targets] of inputs) {
    const functions = [...targets];
    const first = functions[0];
    if (functions.length === 1) {
      single.set(slot, first.name);
      continue;
    }
    const tag = fresh();
    const args = first.parameters[1].map(fresh);
    const name = fresh();
    dispatch.set(slot, name);
    procedures.push([
      0,
      'function',
      { name, parameters: ['params', [tag, ...args]] },
    ]);
    functions.forEach((fn, i) => {
      if (
        fn.parameters[1].length !== args.length ||
        type(fn.name) !== type(first.name)
      ) {
        throw new Error('Inconsistent callback signature');
      }
      if (!tags.has(id(fn.name))) {
        tags.set(id(fn.name), ['number', String(tags.size)]);
      }
      if (i) {
        procedures.push([i, 'else', {}]);
      }
      const last = i === functions.length - 1;
      if (!last) {
        const condition = [
          'equal',
          { left: tag, right: tags.get(id(fn.name)) },
        ];
        procedures.push([i + 1, 'if', { condition }]);
      }
      const call = args.length
        ? ['call', { callee: fn.name, arguments: ['items', args] }]
        : ['call-without-arguments', { callee: fn.name }];
      const depth = i + (last ? 1 : 2);
      procedures.push(
        type(fn.name)
          ? [depth, 'return-value', { value: call }]
          : [depth, 'evaluate', { expression: call }]
      );
    });
  }
  // Where a parameter always receives one named function, resolve it
  // directly. Only erase references, never evaluated arguments.
  const omitted = new Map();
  for (const [, key, a] of rows) {
    if (key === 'function') {
      const skip = a.parameters[1].map((p) => single.get(id(p)));
      if (skip.some(Boolean)) {
        omitted.set(id(a.name), skip);
      }
    }
  }
  function lower(term) {
    if (Array.isArray(term)) {
      const [key, a] = term;
      if (key === 'call' && omitted.has(a.callee[1])) {
        const skip = omitted.get(a.callee[1]);
        const args = a.arguments[1].filter(([kind, arg], i) => {
          if (
            skip[i] &&
            (kind !== 'function-reference' || id(arg.name) !== id(skip[i]))
          ) {
            throw new Error('Unsupported dynamic callback argument');
          }
          return !skip[i];
        });
        return [
          'call',
          { callee: a.callee, arguments: ['items', args.map(lower)] },
        ];
      }
      if (key === 'function-reference') {
        return tags.get(id(a.name));
      }
      if (key === 'invoke' || key === 'invoke-without-arguments') {
        const resolved = single.get(id(a.target));
        const callee = resolved ?? dispatch.get(id(a.target));
        const args = (a.arguments?.[1] ?? []).map(lower);
        return [
          'call',
          {
            callee,
            arguments: ['items', resolved ? args : [a.target, ...args]],
          },
        ];
      }
      return term.map(lower);
    }
    if (term && typeof term === 'object') {
      return Object.fromEntries(
        Object.entries(term).map(([k, v]) => [k, lower(v)])
      );
    }
    return term;
  }
  const program = lower(rows);
  for (const [, key, a] of program) {
    if (key === 'function' && omitted.has(id(a.name))) {
      a.parameters[1] = a.parameters[1].filter((p) => !single.has(id(p)));
    }
  }
  return [...procedures, ...program];
}
