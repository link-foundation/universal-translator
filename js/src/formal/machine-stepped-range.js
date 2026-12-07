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
      const span = spans.get(slot) ?? { first: index, count: 0 };
      span.last = index;
      span.count += 1;
      spans.set(slot, span);
    }
  });
  return spans;
}

const matchesOperations = (instructions, operations) =>
  operations.every(
    (operation, index) => instructions[index]?.[0] === operation
  );

function localTerm(item, spans, variable, first, end) {
  const term = spans.get(variable);
  return (
    variable >= item.parameterCount && term?.first === first && term.last < end
  );
}

const signedTest = (start, end, step, relation) =>
  safeRange(start, end, step) &&
  relation === (step.value > 0 ? 'greaterOrEqual' : 'lessOrEqual');

// Match initialization, test, copy to the loop variable, and cursor update.
// The private cursor must have exactly the five matched accesses. A term slot
// read or written outside the body may have different scope or lifetime.
export function readMachineRange(item, spans, index, exit) {
  const { code, parameterCount } = item;
  if (index < 2 || exit < index + 11) {
    return undefined;
  }
  const initialization = code.slice(index - 2, index);
  const test = code.slice(index + 1, index + 6);
  const advance = code.slice(exit - 5, exit - 1);
  if (
    !matchesOperations(initialization, ['push', 'store']) ||
    !matchesOperations(test, [
      'load',
      'push',
      'compare-jump',
      'load',
      'store',
    ]) ||
    !matchesOperations(advance, ['load', 'push', 'arithmetic', 'store'])
  ) {
    return undefined;
  }
  const [[, initial], [, cursor]] = initialization;
  const [
    [, tested],
    [, bound],
    [, relation, destination],
    [, copied],
    [, variable],
  ] = test;
  const [[, advanced], [, stride], [, operation], [, stored]] = advance;
  const [start, end, step] = [initial, bound, stride].map(number);
  if (
    destination !== code[exit][1] ||
    operation !== 'add' ||
    ![tested, copied, advanced, stored].every((slot) => slot === cursor) ||
    cursor < parameterCount ||
    spans.get(cursor)?.count !== 5 ||
    !localTerm(item, spans, variable, index + 5, exit - 5) ||
    !signedTest(start, end, step, relation)
  ) {
    return undefined;
  }
  return { cursor, variable, start, end, step };
}
