import { number, walk } from '../meta/tree.js';
import { literalRangeBound } from './stepped-range.js';

export const safeRange = (start, end, step) =>
  literalRangeBound(start, end, step, 0) !== undefined;

export function slotMentions(tree) {
  const counts = new Map();
  walk(tree, ({ name, variable }) => {
    for (const binding of [name, variable]) {
      if (typeof binding === 'string') {
        counts.set(binding, (counts.get(binding) ?? 0) + 1);
      }
    }
  });
  return counts;
}

export function slotSpans(code) {
  const spans = new Map();
  code.forEach(([operation, slot], index) => {
    if (operation === 'load' || operation === 'store') {
      const span = spans.get(slot) ?? { first: index, count: 0, writes: 0 };
      span.last = index;
      span.count += 1;
      if (operation === 'store') {
        span.writes += 1;
      }
      spans.set(slot, span);
    }
  });
  return spans;
}

const matchesOperations = (instructions, operations) =>
  operations.every(
    (operation, index) => instructions[index]?.[0] === operation
  );

// For unit strides the copy could also be the first declaration
// of an ordinary loop. Lowering allocates a private cursor after
// the visible term, but allocates a normal counter before its copy.
const privateCursor = (cursor, variable, step) =>
  step.value !== 1 || variable < cursor;

function localTerm(item, spans, variable, first, end) {
  const term = spans.get(variable);
  return (
    variable >= item.parameterCount && term?.first === first && term.last < end
  );
}

const signedTest = (start, end, step, relation) =>
  safeRange(start, end, step) &&
  relation === (step.value > 0 ? 'greaterOrEqual' : 'lessOrEqual');

const isLocalUnitCursor = (span, index, exit) =>
  span?.first === index - 1 && span.last === exit - 2 && span.writes === 2;

// Match initialization, test and update before looking at loop-local slots.
export function readMachineRange(item, spans, index, guardEnd, exit) {
  const { code, parameterCount } = item;
  // A range has a single comparison. A compound guard belongs to a while loop.
  if (index < 2 || guardEnd !== index + 4 || exit < index + 9) {
    return undefined;
  }
  const initialization = code.slice(index - 2, index);
  const test = code.slice(index + 1, index + 6);
  const advance = code.slice(exit - 5, exit - 1);
  if (
    !matchesOperations(initialization, ['push', 'store']) ||
    !matchesOperations(test, ['load', 'push', 'compare-jump']) ||
    !matchesOperations(advance, ['load', 'push', 'arithmetic', 'store'])
  ) {
    return undefined;
  }
  const [[, initial], [, cursor]] = initialization;
  const [[, tested], [, bound], [, relation, exitTarget]] = test;
  const [[, advanced], [, stride], [, operation], [, stored]] = advance;
  const [start, end, step] = [initial, bound, stride].map(number);
  if (
    exitTarget !== code[exit][1] ||
    operation !== 'add' ||
    ![tested, advanced, stored].every((slot) => slot === cursor) ||
    cursor < parameterCount ||
    !signedTest(start, end, step, relation)
  ) {
    return undefined;
  }
  return readRangeBody(item, spans, index, exit, { cursor, start, end, step });
}

function readRangeBody(item, spans, index, exit, controls) {
  const { code } = item;
  const { cursor, step, ...bounds } = controls;
  const [beforeUpdate, label] = code[exit - 6];
  const restart = beforeUpdate === 'label' ? label : undefined;
  const bodyEnd = restart ? exit - 6 : exit - 5;
  const copy = code.slice(index + 4, index + 6);
  const cursorSpan = spans.get(cursor);
  const [, copied] = copy[0];
  const [, variable] = copy[1];
  // The cursor must have exactly the five matched accesses and the copy
  // must be local to the loop.
  if (
    index + 6 <= bodyEnd &&
    matchesOperations(copy, ['load', 'store']) &&
    copied === cursor &&
    privateCursor(cursor, variable, step) &&
    cursorSpan?.count === 5 &&
    localTerm(item, spans, variable, index + 5, bodyEnd)
  ) {
    return {
      ...controls,
      variable,
      bodyStart: index + 6,
      bodyEnd,
      restart,
    };
  }
  // The simple unit loop writes its local term only on entry and advance.
  const bodyStart = index + 4;
  if (
    restart &&
    step.value === 1 &&
    bodyStart <= bodyEnd &&
    isLocalUnitCursor(cursorSpan, index, exit) &&
    !code
      .slice(bodyStart, bodyEnd)
      .some(
        ([operation, target]) =>
          operation === 'jump' && target === code[index][1]
      )
  ) {
    return {
      cursor,
      variable: cursor,
      ...bounds,
      bodyStart,
      bodyEnd,
      restart,
    };
  }
  return undefined;
}
