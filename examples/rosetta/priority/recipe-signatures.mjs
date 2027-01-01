// Shared fixture-only inference for typed callbacks and array arguments.
import { infer } from './typed-inference.mjs';

const isFunction = ({ kind }) =>
  kind === 'function' || kind === 'function-without-parameters';

export function id([kind, name]) {
  if (kind !== 'name' || !/^(?:var|pos)\d+$/u.test(name)) {
    throw new Error('Expected recipe identifier');
  }
  return name;
}

// A literal binding carries its original spelling through the target's
// restricted identifier alphabet. Code points distinguish upper/lower case
// even when the native compiler folds its names. Recipe variables and
// letter-only literals cannot collide with the reserved utid_ prefix.
export function encodeLiteral(name) {
  if (!/^\p{L}+$/u.test(name)) {
    throw new Error('Expected a literal identifier');
  }
  const codes = Array.from(name, (c) => c.codePointAt(0).toString(16));
  return `utid_${codes.join('_')}`;
}

// The same private name can be reused in independent procedures and
// sibling loops. Give every binding a distinct identity before inference.
export function scopedRows(rows, recordLiteral) {
  const functions = new Set(
    rows.filter(([, kind]) => isFunction({ kind })).map(([, , a]) => id(a.name))
  );
  let serial = 0;
  const scopes = [new Map()];
  function bind(scope, term) {
    while (functions.has(`var${serial}`)) {
      serial++;
    }
    const name = ['name', `var${serial++}`];
    if (term[0] === 'literal-name' && /^\p{L}+$/u.test(term[1])) {
      if (recordLiteral === 'encoded') {
        // A single word survives both camel-case and snake-case writers.
        name[1] = encodeLiteral(term[1]).replaceAll('_', 'x') + name[1];
      } else {
        recordLiteral?.(name[1], term[1]);
      }
      scope.set(term[1], name);
    } else {
      scope.set(id(term), name);
    }
    return name;
  }
  function resolve(term) {
    if (Array.isArray(term)) {
      if (term[0] === 'name' || term[0] === 'literal-name') {
        return (
          scopes.findLast((scope) => scope.has(term[1]))?.get(term[1]) ?? term
        );
      }
      if (term[0] === 'lambda') {
        const local = new Map();
        scopes.push(local);
        const params = term[1].parameters[1].map((p) => bind(local, p));
        const body = resolve(term[1].body);
        scopes.pop();
        return ['lambda', { parameters: ['params', params], body }];
      }
      return term.map(resolve);
    }
    if (term && typeof term === 'object') {
      // Keep symbol metadata, including the explicit text fill marker.
      return Object.fromEntries(
        Reflect.ownKeys(term).map((field) => [field, resolve(term[field])])
      );
    }
    return term;
  }
  return rows.map(([level, kind, a]) => {
    scopes.length = level + 1;
    scopes[level] ??= new Map();
    if (isFunction({ kind })) {
      const parameters = new Map();
      scopes.push(parameters);
      const params = (a.parameters?.[1] ?? []).map((p) => bind(parameters, p));
      return [level, kind, { name: a.name, parameters: ['params', params] }];
    }
    const fields = resolve(a);
    if (kind === 'declare') {
      fields.name = bind(scopes[level], a.name);
    }
    return [level, kind, fields];
  });
}

// A loop counter is a binding too. Give it a slot before resolving the
// body so that a fresh parameter or local cannot reuse its spelling.
export function scopedLocals(rows, recordLiteral) {
  const counters = new Set();
  const bindings = [];
  for (const row of rows) {
    const [depth, kind, fields] = row;
    if (kind === 'for' || kind === 'for-stepped') {
      counters.add(bindings.length);
      bindings.push([
        depth,
        'declare',
        { name: fields.variable, value: fields.start },
      ]);
    }
    bindings.push(row);
  }
  return scopedRows(bindings, recordLiteral).filter((_, i) => !counters.has(i));
}

// Resolve callback arguments from the named functions passed at call sites.
// These constraints are only for inference. Calls in the source still go
// through the supplied function pointer, including nested invocations.
function callbackInputs(rows) {
  const procedures = new Map();
  const inputs = new Map();
  for (const [, kind, a] of rows) {
    if (isFunction({ kind })) {
      procedures.set(id(a.name), a);
    }
  }
  function visit(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'call') {
      const { callee, arguments: args } = term[1];
      args[1].forEach(([key, arg], i) => {
        if (key === 'function-reference') {
          const slot = id(procedures.get(id(callee)).parameters[1][i]);
          const targets = inputs.get(slot) ?? new Set();
          targets.add(procedures.get(id(arg.name)));
          inputs.set(slot, targets);
        }
      });
    }
    Object.values(term).forEach(visit);
  }
  visit(rows);
  return inputs;
}

function closureHandles(rows) {
  const handles = new Set();
  let current;
  for (const [, kind, a] of rows) {
    if (isFunction({ kind })) {
      current = id(a.name);
    }
    if (kind === 'return-value' && a.value[0] === 'lambda') {
      handles.add(current);
    }
    if (
      kind === 'declare' &&
      a.value[0] === 'call' &&
      handles.has(a.value[1].callee[1])
    ) {
      handles.add(id(a.name));
    }
  }
  return handles;
}

// The shared fixture inference assumes 32-bit integers. Infer from the
// literal category alone after checking the signed 64-bit range. The
// writer always emits the original digits, without a Number round trip.
export function callbackTypes(rows) {
  const terms = new WeakMap();
  const inputs = callbackInputs(rows);
  const constraints = [];
  const handles = closureHandles(rows);
  const lifted = handles.size > 0;
  const integer = ['number', '0'];
  function constrain(fn, args) {
    const call = ['call', { callee: fn.name, arguments: ['items', args] }];
    constraints.push([0, 'evaluate', { expression: call }]);
    return call;
  }
  function invocation(a) {
    const args = (a.arguments?.[1] ?? []).map(shape);
    if (lifted && args.length === 1) {
      return integer;
    }
    const targets = inputs.get(id(a.target));
    if (!targets) {
      throw new Error('Unknown callback parameter');
    }
    return [...targets].map((fn) => constrain(fn, args))[0];
  }
  function shape(item) {
    if (Array.isArray(item)) {
      if (item[0] === 'number') {
        return numberShape(item[1]);
      }
      const result = ['invoke', 'invoke-without-arguments'].includes(item[0])
        ? invocation(item[1])
        : item.map(shape);
      terms.set(item, result);
      return result;
    }
    if (item && typeof item === 'object') {
      return Object.fromEntries(
        Object.entries(item).map(([k, v]) => [k, shape(v)])
      );
    }
    return item;
  }
  const shaped = shape(rows);
  if (lifted) {
    for (const targets of inputs.values()) {
      for (const fn of targets) {
        constrain(fn, [integer]);
      }
    }
  }
  const type = infer([...shaped, ...constraints]);
  return {
    inputs,
    handles,
    lifted,
    type: (term) =>
      type(
        term[0] === 'number' ? numberShape(term[1]) : (terms.get(term) ?? term)
      ),
  };
}

function numberShape(text) {
  if (
    !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(text) ||
    !Number.isFinite(Number(text))
  ) {
    throw new Error('Invalid numeric literal');
  }
  if (/[.eE]/u.test(text)) {
    return ['number', '0.0'];
  }
  const integer = BigInt(text);
  if (BigInt.asIntN(64, integer) !== integer) {
    throw new Error('Integer outside signed 64-bit range');
  }
  return ['number', '0'];
}

// Empty Python lists use a zero-length allocation with a dummy integer
// fill. A nonempty literal passed to the same parameter supplies the
// element type without changing any value or evaluating another argument.
export function specializeEmptyArrays(rows) {
  const fills = new Map();
  const pending = [];
  function visit(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'call') {
      const { callee, arguments: args } = term[1];
      args[1].forEach(([kind, fields], i) => {
        const slot = `${callee[1]}:${i}`;
        if (kind === 'array') {
          const first = fields.elements[1][0];
          if (first?.[0] === 'text') {
            fills.set(slot, ['text', '']);
          }
          if (first?.[0] === 'number' && /[.eE]/u.test(first[1])) {
            fills.set(slot, ['number', '0.0']);
          }
        }
        if (
          kind === 'new-array' &&
          fields.length[0] === 'number' &&
          fields.length[1] === '0' &&
          fields.fill[0] === 'number' &&
          fields.fill[1] === '0'
        ) {
          pending.push([slot, fields]);
        }
      });
    }
    Object.values(term).forEach(visit);
  }
  visit(rows);
  for (const [slot, fields] of pending) {
    fields.fill = fills.get(slot) ?? fields.fill;
  }
}
