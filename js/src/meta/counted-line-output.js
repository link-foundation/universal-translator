// Recognize bounded loops that flush numbered lines on a periodic restart.
export const isName = (value, name) =>
  value?.kind === 'Name' && value.name === name;
export const isBound = (value) =>
  value?.kind === 'Number' &&
  Number.isSafeInteger(value.value) &&
  value.value >= 0;
const validLineText = (value) => value !== '' && !/[\0\r\n]/u.test(value);
export const isLineText = (value) =>
  value?.kind === 'Text' && validLineText(value.value);

export const isPrint = (statement, newline) =>
  statement?.kind === 'Print' && statement.newline === newline;

export const isContinue = (statement) =>
  statement?.kind === 'LoopControl' && statement.action === 'continue';

export function partsOf(value, length) {
  return value?.kind === 'Interpolation' && value.parts.length === length
    ? value.parts
    : [];
}

export function restartBranch(loop) {
  if (loop.kind !== 'CountingLoop' || loop.step) {
    return undefined;
  }
  const [branch, write] = loop.body.statements;
  if (
    loop.body.statements.length === 2 &&
    branch.kind === 'If' &&
    !branch.otherwise
  ) {
    return { branch, write };
  }
  return undefined;
}

function linePeriod(condition, variable) {
  const remainder = condition.left;
  if (
    condition.kind === 'Binary' &&
    condition.operator === 'equal' &&
    condition.right.kind === 'Number' &&
    condition.right.value === 0 &&
    remainder.kind === 'Binary' &&
    remainder.operator === 'remainder' &&
    isName(remainder.left, variable) &&
    isBound(remainder.right)
  ) {
    return remainder.right.value;
  }
  return 0;
}

// Only delay output when each line is bounded and the terminal counter is
// guaranteed to trigger the last flush.
export function periodicLineLayout(loop, branch, separator) {
  const period = linePeriod(branch.condition, loop.variable);
  if (
    !period ||
    separator?.kind !== 'Text' ||
    !isBound(loop.start) ||
    !isBound(loop.end)
  ) {
    return undefined;
  }
  const start = loop.start.value;
  const end = loop.end.value;
  return isCompleteLineRange(start, end, period, separator.value)
    ? { start, end, period }
    : undefined;
}

export function isCompleteLineRange(start, end, period, separator) {
  const count = end - start;
  const last = end - 1;
  return (
    count > 0 &&
    last <= 999999 &&
    period > 0 &&
    validLineText(separator) &&
    last % period === 0 &&
    Math.min(count, period) * (String(last).length + separator.length) <= 65536
  );
}

export function restartOutput(loop) {
  const match = restartBranch(loop);
  if (!match) {
    return undefined;
  }
  const { branch, write } = match;
  const [flush, restart] = branch.then.statements;
  const [term, separator] = partsOf(write.value, 2);
  if (
    branch.then.statements.length === 2 &&
    isPrint(flush, true) &&
    isName(flush.value, loop.variable) &&
    isContinue(restart) &&
    isPrint(write, false) &&
    isName(term, loop.variable)
  ) {
    const layout = periodicLineLayout(loop, branch, separator);
    if (layout) {
      return { branch, flush, restart, term, separator, ...layout };
    }
  }
  return undefined;
}
