import { lowerCallbacks } from './recipe-callbacks.mjs';
import { callbackTypes, scopedRows } from './recipe-signatures.mjs';
import { functions, id } from './typed-inference.mjs';

function containsReference(term) {
  if (Array.isArray(term)) {
    return term[0] === 'function-reference' || term.some(containsReference);
  }
  return (
    term &&
    typeof term === 'object' &&
    Object.values(term).some(containsReference)
  );
}

// An action that recurs under a guard cannot be expanded inline.
// Keep the call and give value-only dialects a completion status.
function guardedRecursion(body, fields) {
  const recursive = body.filter(
    ([, kind, a]) =>
      kind === 'evaluate' &&
      a.expression[0] === 'call' &&
      a.expression[1].callee[1] === fields.name[1]
  );
  return (
    recursive.length > 0 &&
    recursive.every(
      ([depth, , a]) =>
        depth > 1 &&
        fields.parameters?.[1].length === a.expression[1].arguments[1].length
    )
  );
}

// Some fixture dialects only have value-returning functions. Expand a
// procedure at a statement call, evaluating each actual exactly once before
// the body. scopedRows separates the locals of repeated invocations.
function expandProcedures(rows, scope = scopedRows) {
  const procedures = new Map();
  const program = [];
  for (let i = 0; i < rows.length;) {
    const [, kind, fields] = rows[i];
    if (!functions.has(kind)) {
      program.push(rows[i++]);
      continue;
    }
    const start = i++;
    while (i < rows.length && rows[i][0] > 0) {
      i++;
    }
    const body = rows.slice(start + 1, i);
    if (body.some(([, key]) => key === 'return-value')) {
      program.push(...rows.slice(start, i));
    } else if (guardedRecursion(body, fields)) {
      program.push(...rows.slice(start, i), [
        1,
        'return-value',
        { value: ['number', '0'] },
      ]);
    } else {
      procedures.set(id(fields.name), {
        body,
        params: fields.parameters?.[1] ?? [],
      });
    }
  }
  const active = new Set();
  function expand([depth, kind, fields]) {
    if (
      kind !== 'evaluate' ||
      !['call', 'call-without-arguments'].includes(fields.expression[0])
    ) {
      return [[depth, kind, fields]];
    }
    const call = fields.expression[1];
    const name = id(call.callee);
    const proc = procedures.get(name);
    if (!proc) {
      return [[depth, kind, fields]];
    }
    const args = call.arguments?.[1] ?? [];
    if (active.has(name) || proc.params.length !== args.length) {
      throw new Error('Recursive or mismatched procedure call');
    }
    active.add(name);
    const bindings = proc.params.map((param, i) => [
      depth,
      'declare',
      { name: param, value: args[i] },
    ]);
    const body = proc.body.flatMap(([d, key, data]) =>
      expand([depth + d - 1, key, data])
    );
    active.delete(name);
    return [...bindings, ...body];
  }
  return scope(program.flatMap(expand));
}

// A direct procedure call needs the same argument snapshots as a callback.
// Resolve the caller's locals first so the parameters cannot capture them.
export function expandActions(rows, scope = scopedRows) {
  if (
    !rows.some(
      ([, kind, fields]) =>
        kind === 'evaluate' &&
        ['call', 'call-without-arguments'].includes(fields.expression[0])
    )
  ) {
    return rows;
  }
  return expandProcedures(scope(rows), scope);
}

export function typedCallbacks(rows) {
  if (!containsReference(rows)) {
    return rows;
  }
  const scoped = scopedRows(rows);
  return expandProcedures(lowerCallbacks(scoped, callbackTypes(scoped)));
}
