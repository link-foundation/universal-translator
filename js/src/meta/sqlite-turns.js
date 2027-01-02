// A single input loop may alternate between reading a command and making
// an automatic move. Compute an invariant for its integer columns, then
// verify that every path from the invariant terminates on empty input.
import { isRandomBound } from './runtime-operations.js';

function check(ok) {
  if (!ok) {
    throw new RangeError('Unproved SQLite interactive loop');
  }
}

// Keep a draw in its own transition, never inside a predicate or alongside
// another effect. SQLite may reorder the operands of a compound expression.
export function drawValue(value) {
  let draw = value,
    offset = 0;
  if (value.kind === 'Binary' && value.operator === 'add') {
    const [constant, random] =
      value.left.kind === 'Number'
        ? [value.left, value.right]
        : [value.right, value.left];
    if (constant.kind !== 'Number' || !Number.isSafeInteger(constant.value)) {
      return false;
    }
    offset = constant.value;
    draw = random;
  }
  return (
    draw.kind === 'RandomBelow' &&
    draw.arguments.length === 1 &&
    isRandomBound(draw.arguments[0]) &&
    offset <= Number.MAX_SAFE_INTEGER - (draw.arguments[0].value - 1)
  );
}

function interval(low, high = low, size) {
  check(Number.isSafeInteger(low) && Number.isSafeInteger(high) && low <= high);
  return { low, high, size };
}

function union(a, b) {
  check(a.size === b.size);
  return interval(Math.min(a.low, b.low), Math.max(a.high, b.high), a.size);
}

function position(bounds, index, limit) {
  const high =
    ['less', 'lessOrEqual'].includes(limit?.operator) &&
    limit.right.kind === 'Number' &&
    JSON.stringify(index) === JSON.stringify(limit.left)
      ? limit.right.value - Number(limit.operator === 'less')
      : Infinity;
  check(bounds.low >= 0 && Math.min(bounds.high, high) < bounds.size);
}

function evaluate(expr, state, limit) {
  const value = (part) => evaluate(part, state);
  switch (expr.kind) {
    case 'Number':
      return interval(expr.value);
    case 'Name':
      return state.get(expr.name);
    case 'RandomBelow':
      return interval(0, expr.arguments[0].value - 1);
    case 'ArrayLiteral': {
      if (expr.elements[0].kind === 'Text') {
        return interval(-1, 1, expr.elements.length);
      }
      const ns = expr.elements.map((n) => n.value);
      return interval(Math.min(...ns), Math.max(...ns), ns.length);
    }
    case 'Index': {
      const array = value(expr.array);
      position({ ...value(expr.index), size: array.size }, expr.index, limit);
      return interval(array.low, array.high);
    }
    case 'IndexAssignment': {
      const array = state.get(expr.name);
      position({ ...value(expr.index), size: array.size }, expr.index, limit);
      return union(array, {
        ...evaluate(expr.value, state, limit),
        size: array.size,
      });
    }
    case 'Interpolation':
      expr.parts.forEach(value);
      return interval(-1, 1);
    case 'ReadLine':
    case 'Text':
      return interval(-1, 1);
    case 'Binary': {
      const a = value(expr.left);
      const b = value(expr.right);
      if (expr.operator === 'add') {
        return interval(a.low + b.low, a.high + b.high);
      }
      check(expr.operator === 'subtract');
      return interval(a.low - b.high, a.high - b.low);
    }
    default:
      check(false);
  }
}

function lineChoice({ left, right, operator }, state, eof) {
  const [line, text] = left.arguments;
  check(line.kind === 'Name' && text.kind === 'Text' && right.value === 0);
  check(['equal', 'notEqual'].includes(operator));
  return eof && state.get(line.name).low === 0
    ? (text.value === '') === (operator === 'equal')
    : undefined;
}

function branch(test, state, eof) {
  const { left, right, operator } = test;
  if (operator === 'or' || operator === 'and') {
    const a = branch(left, state, eof);
    const b = branch(right, state, eof);
    const decisive = operator === 'or';
    return a === decisive || b === decisive
      ? decisive
      : a === b
        ? a
        : undefined;
  }
  check(right.kind === 'Number');
  if (left.kind === 'TextCompare') {
    return lineChoice(test, state, eof);
  }
  const { low, high } = evaluate(left, state);
  const n = right.value - Number(operator === 'less');
  if (operator === 'lessOrEqual' || operator === 'less') {
    return high <= n ? true : low > n ? false : undefined;
  }
  check(operator === 'equal');
  return low === high ? low === n : n < low || n > high ? false : undefined;
}

function narrow(test, state, yes) {
  if (test.operator !== 'equal' || test.left.kind !== 'Name') {
    return;
  }
  const key = test.left.name;
  const { low, high } = state.get(key);
  const n = test.right.value;
  state.set(
    key,
    yes
      ? interval(n)
      : interval(low + Number(low === n), high - Number(high === n))
  );
}

export function checkTurns(steps) {
  const start = steps.at(-1).next;
  check(
    !steps.at(-1).key &&
      steps[start]?.guard &&
      steps[start].next === steps.length
  );
  const seed = new Map();
  for (const [i, step] of steps.entries()) {
    if (i < start) {
      check(!step.guard && step.next === i + 1);
      const v = evaluate(step.value, seed);
      if (step.key) {
        seed.set(step.key, v);
      }
    } else if (i < steps.length - 1) {
      check(step.next > start);
    }
  }
  let budget = 8192;
  // Inner loops are checked on every path, sharing the same step budget.
  function run(initial, eof, repeat) {
    const pending = [[start, initial]];
    while (pending.length) {
      const [pc, state] = pending.pop();
      path(pc, state, eof, repeat, pending);
    }
  }
  function path(i, state, eof, repeat, pending) {
    let limit;
    while (i < steps.length) {
      check(--budget >= 0);
      const { guard, value, key, next } = steps[i];
      if (guard) {
        const choice = branch(guard, state, eof);
        if (choice !== true) {
          const no = new Map(state);
          narrow(guard, no, false);
          pending.push([next, no]);
        }
        if (choice === false) {
          return;
        }
        narrow(guard, state, true);
        limit = guard;
        i++;
        continue;
      }
      if (value) {
        const result =
          eof && value.kind === 'ReadLine'
            ? interval(0)
            : evaluate(value, state, limit);
        if (key) {
          state.set(key, result);
        }
      }
      if (next === start) {
        repeat(state);
        return;
      }
      limit = undefined;
      i = next;
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    run(new Map(seed), false, (state) => {
      for (const [key, old] of seed) {
        const merged = union(old, state.get(key));
        if (old.low !== merged.low || old.high !== merged.high) {
          changed = true;
        }
        seed.set(key, merged);
      }
    });
  }
  const finish = (state, n) => {
    check(n <= 3);
    run(state, true, (next) => finish(next, n + 1));
  };
  finish(new Map(seed), 0);
}
