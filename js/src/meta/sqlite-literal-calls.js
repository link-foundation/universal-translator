// A closed helper can use data-dependent loops. Prove every concrete call
// terminates before emitting the recursive query, and repeat on SQL readback.
// SQLite still executes the original body, including local array updates.
import { walk } from './tree.js';

export function literalCalls(body, main) {
  let scalar = false;
  walk(body, ({ kind }) => {
    scalar ||= [
      'TextItem',
      'TextSlice',
      'TextCompare',
      'TextLength',
      'TextUtf16Length',
    ].includes(kind);
  });
  return (
    scalar &&
    main.statements.every(
      ({ kind, value }) =>
        ['Blank', 'Comment'].includes(kind) ||
        (kind === 'Print' &&
          value?.kind === 'Call' &&
          value.arguments[0]?.kind === 'Text')
    )
  );
}

// SQL may evaluate both halves of AND. Give an indexed right operand its
// own transition so a failed bounds check exits the loop before the read.
export function loopGuards(guard) {
  if (guard.operator === 'and') {
    let indexed = false;
    walk(guard.right, (part) => {
      indexed ||= part.kind === 'Index';
    });
    if (indexed) {
      return [guard.left, guard.right];
    }
  }
  return [guard];
}

function compare(left, right) {
  const a = [...left];
  const b = [...right];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return Math.sign(a[i].codePointAt(0) - b[i].codePointAt(0));
    }
  }
  return Math.sign(a.length - b.length);
}

function binary(operator, left, right) {
  switch (operator) {
    case 'and':
      return left && right;
    case 'or':
      return left || right;
    case 'equal':
      return left === right;
    case 'notEqual':
      return left !== right;
    case 'less':
      return left < right;
    case 'lessOrEqual':
      return left <= right;
    case 'greater':
      return left > right;
    case 'greaterOrEqual':
      return left >= right;
    default:
      return arithmetic(operator, left, right);
  }
}

function arithmetic(operator, left, right) {
  if (['divide', 'floorDivide'].includes(operator) && right <= 0) {
    throw new RangeError('Invalid SQLite divisor');
  }
  switch (operator) {
    case 'add':
      return left + right;
    case 'subtract':
      return left - right;
    case 'multiply':
      return left * right;
    case 'divide':
      return Math.trunc(left / right);
    case 'floorDivide':
      return Math.floor(left / right);
    case 'remainder':
      return left % right;
    default:
      throw new RangeError('Invalid SQLite scalar operator');
  }
}

function checkedIndex(array, index) {
  if (!Array.isArray(array) || index < 0 || index >= array.length) {
    throw new RangeError('Invalid SQLite local array index');
  }
  return index;
}

function scalar(expr, values, read) {
  switch (expr.kind) {
    case 'Text':
      return expr.value;
    case 'Number':
      return expr.value;
    case 'Name':
      return values.get(expr.name);
    case 'Index': {
      const array = values.get(expr.array.name);
      return array[checkedIndex(array, read(expr.index))];
    }
    case 'Binary':
      return binary(expr.operator, read(expr.left), read(expr.right));
    case 'Unary':
      return !read(expr.operand);
    case 'Interpolation':
      return expr.parts.map(read).join('');
    default:
      break;
  }
  return textOperation(expr, read);
}

function textOperation(expr, read) {
  const [input, first, end] = (expr.arguments ?? []).map(read);
  switch (expr.kind) {
    case 'TextCompare':
      return compare(input, first);
    case 'TextLength':
      return [...input].length;
    case 'TextUtf16Length':
      return input.length;
    case 'TextItem':
      return [...input][first] ?? '';
    case 'TextSlice':
      return [...input].slice(Math.max(0, first), Math.max(0, end)).join('');
    default:
      throw new RangeError('Expected scalar operation in SQLite call');
  }
}

export function checkLiteralCalls(helper, main) {
  // Bound both CPU and intermediate text, including repeated reads in
  // nested comparisons. The budget is shared by the entire batch.
  const keys = [...helper.types.keys()];
  const values = new Map();
  let work = 600000;
  let units = 16000000;
  // Match the maximum recursive payload of the integer flow planner.
  let cells = 20_000 * 1024;
  let width = 0;
  function read(expr) {
    if (--work < 0) {
      throw new RangeError('SQLite call exceeds operation limit');
    }
    const result = scalar(expr, values, read);
    if (typeof result === 'string') {
      units -= result.length;
      if (
        result.length > 16384 ||
        units < 0 ||
        /[\ud800-\udfff]/u.test(result)
      ) {
        throw new RangeError('Invalid or oversized SQLite text');
      }
    } else if (typeof result !== 'boolean' && !Number.isSafeInteger(result)) {
      throw new RangeError('Invalid SQLite integer');
    }
    return result;
  }
  function execute({ key, value }) {
    if (value.kind === 'NewArray') {
      const size = read(value.length);
      if (size < 0 || size > 64) {
        throw new RangeError('Invalid SQLite local array length');
      }
      width += size - (values.get(key)?.length ?? 0);
      values.set(key, Array(size).fill(0));
    } else if (value.kind === 'IndexAssignment') {
      const array = values.get(key);
      array[checkedIndex(array, read(value.index))] = read(value.value);
    } else {
      const result = read(value);
      if (key) {
        values.set(key, result);
      }
    }
  }
  for (const { value } of main.steps) {
    values.clear();
    width = 0;
    value.arguments.forEach((arg, i) => values.set(keys[i], read(arg)));
    for (let pc = 0; pc < helper.steps.length;) {
      const step = helper.steps[pc];
      cells -= width;
      if (cells < 0) {
        throw new RangeError('SQLite local array budget exceeded');
      }
      if (step.guard && read(step.guard)) {
        pc++;
        continue;
      }
      if (step.value) {
        execute(step);
      }
      pc = step.next;
    }
  }
}
