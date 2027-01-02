// Inline eager integer readers with independent state for every call site.
import { block, name, node, number, rewrite, walk } from './tree.js';
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const declare = (key, value) =>
  node('Declaration', { name: key, type: 'integer', mutable: true, value });
function boundedSearch(item, rest) {
  return (
    item.kind === 'CountingLoop' &&
    item.start.kind === 'Number' &&
    item.end.kind === 'Number' &&
    item.end.value - item.start.value <= 256 &&
    rest.length === 1 &&
    rest[0].kind === 'Return' &&
    rest[0].value?.kind === 'Number'
  );
}
function lower(items, result, live) {
  const body = [];
  for (const [i, item] of items.entries()) {
    if (item.kind === 'Return' && item.value && i === items.length - 1) {
      body.push(set(result, item.value), set(live, number(0)));
      continue;
    }
    if (
      item.kind === 'If' &&
      !item.otherwise &&
      item.then.statements.at(-1)?.kind === 'Return'
    ) {
      const rest = items.slice(i + 1);
      body.push({
        ...item,
        then: block(lower(item.then.statements, result, live)),
        ...(rest.length ? { otherwise: block(lower(rest, result, live)) } : {}),
      });
      break;
    }
    // After the first match, the remaining bounded iterations are no-ops.
    if (boundedSearch(item, items.slice(i + 1))) {
      body.push(set(result, items[i + 1].value), {
        ...item,
        body: block([
          node('If', {
            condition: node('Binary', {
              operator: 'equal',
              left: name(live),
              right: number(1),
            }),
            then: block(lower(item.body.statements, result, live)),
          }),
        ]),
      });
      break;
    }
    body.push(item);
  }
  return body;
}
function unsupported(fn, fields) {
  return (
    fn?.kind !== 'Function' ||
    fn.parameters.length ||
    fn.comments?.length ||
    fn.returnType !== 'integer' ||
    !Object.keys(fn).every((k) => fields.has(k)) ||
    fn.body.statements.at(-1)?.kind !== 'Return'
  );
}
export function inlineScanner(program, fields, plan) {
  const [fn, ...rest] = program.functions ?? [];
  if (rest.length || unsupported(fn, fields)) {
    return;
  }
  let blocked = false,
    reads = false,
    returns = 0,
    calls = 0;
  walk(program, (p) => {
    blocked ||= [p.name, p.variable].some((k) => k?.startsWith?.('utscan'));
  });
  walk(fn.body, (p) => {
    reads ||= p.kind === 'ReadCharacter';
    if (p.kind === 'Return') {
      returns++;
    }
  });
  if (blocked || !reads || returns > 16) {
    return;
  }
  const main = rewrite(program.main, (p) => {
    if (p.kind !== 'Block') {
      return p;
    }
    return block(
      p.statements.flatMap((item) => {
        const call = item.value;
        if (
          !['Declaration', 'Assignment'].includes(item.kind) ||
          call?.kind !== 'Call' ||
          call.callee !== fn.name ||
          call.arguments.length ||
          calls >= 8
        ) {
          return [item];
        }
        const prefix = `utscan${calls++}`;
        const result = `${prefix}result`,
          live = `${prefix}live`;
        const body = rewrite(fn.body, (v) => {
          for (const key of ['name', 'variable']) {
            if (typeof v[key] === 'string') {
              v[key] = `${prefix}x${v[key]}`;
            }
          }
          return v;
        });
        return [
          declare(result, number(0)),
          declare(live, number(1)),
          ...lower(body.statements, result, live),
          { ...item, value: name(result) },
        ];
      })
    );
  });
  const next = { ...program, functions: [], main };
  return calls && plan(next) ? next : undefined;
}

// Start with unknown columns. On EOF every character read returns empty.
// Follow both successors of unknown conditions, rejecting any path that
// could take the back edge again or exhaust the proof budget.
function known(expr, state) {
  if (expr.kind === 'ReadCharacter') {
    return '';
  }
  if (expr.kind === 'Name') {
    return state.get(expr.name);
  }
  if (['Number', 'Text'].includes(expr.kind)) {
    return expr.value;
  }
  if (expr.kind === 'TextCompare') {
    const [a, b] = expr.arguments.map((x) => known(x, state));
    if (
      typeof a === 'string' &&
      typeof b === 'string' &&
      (a === b || !a || !b)
    ) {
      return Number(Boolean(a)) - Number(Boolean(b));
    }
  }
  if (expr.kind !== 'Binary') {
    return;
  }
  const a = known(expr.left, state),
    b = known(expr.right, state);
  return compare(expr.operator, a, b);
}
function compare(op, a, b) {
  if (op === 'and' && (a === false || b === false)) {
    return false;
  }
  if (op === 'or' && (a === true || b === true)) {
    return true;
  }
  if (a === undefined || b === undefined) {
    return;
  }
  return applyOperator(op, a, b);
}
function applyOperator(op, a, b) {
  switch (op) {
    case 'equal':
      return a === b;
    case 'notEqual':
      return a !== b;
    case 'less':
      return a < b;
    case 'greater':
      return a > b;
    case 'greaterOrEqual':
      return a >= b;
    case 'lessOrEqual':
      return a <= b;
    case 'and':
      return a && b;
    case 'or':
      return a || b;
    default:
      return undefined;
  }
}
export function characterExit(steps, start) {
  if (!steps.slice(start).some((s) => s.value?.kind === 'ReadCharacter')) {
    return false;
  }
  const pending = [[start + 1, new Map()]];
  let budget = 1024;
  while (pending.length) {
    const [i, state] = pending.pop();
    if (--budget < 0 || i <= start) {
      return false;
    }
    if (i === steps.length) {
      if (known(steps[start].guard, state) !== false) {
        return false;
      }
      continue;
    }
    const { guard, next, key, value } = steps[i];
    if (guard) {
      const test = known(guard, state);
      if (test !== false) {
        pending.push([i + 1, new Map(state)]);
      }
      if (test === true) {
        continue;
      }
    } else if (key) {
      state.set(key, value && known(value, state));
    }
    pending.push([next, state]);
  }
  return true;
}
