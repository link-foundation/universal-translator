import { neutralName } from '../meta/names.js';
import { add, node, rewrite, text, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

const isName = (value, name) => value?.kind === 'Name' && value.name === name;
const isEmptyText = (value) => value?.kind === 'Text' && value.value === '';
const isBound = (value) =>
  value?.kind === 'Number' &&
  Number.isSafeInteger(value.value) &&
  value.value >= 0;
const isLineText = (value) =>
  value?.kind === 'Text' &&
  value.value !== '' &&
  !/[\0\r\n]/u.test(value.value);

// Buffer a complete line only when every iteration contributes literal
// text and the range proves the line fits in bounded memory.
function isBoundedLine(outer, inner, value) {
  if (
    inner?.kind !== 'CountingLoop' ||
    inner.step ||
    outer.variable === inner.variable ||
    !isBound(inner.start) ||
    !isLineText(value)
  ) {
    return false;
  }
  const outerBound = isName(inner.end, outer.variable);
  if (outerBound && (outer.step || !isBound(outer.start))) {
    return false;
  }
  const end = outerBound ? outer.end : inner.end;
  return (
    isBound(end) &&
    Math.max(0, end.value - inner.start.value) * value.value.length <= 65536
  );
}

function nameCounts(program) {
  const counts = new Map();
  walk(program, ({ name, variable, callee, parameters, mainParameters }) => {
    for (const value of [
      name,
      variable,
      callee,
      ...(parameters ?? []).map((parameter) => parameter.name ?? parameter),
      ...(mainParameters ?? []).map((parameter) => parameter.name),
    ]) {
      if (typeof value !== 'string') {
        continue;
      }
      const key = neutralName(value.split('.')[0]);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });
  return counts;
}

const withBody = (loop, statements) => ({
  ...loop,
  body: { ...loop.body, statements },
});

const isPrint = (statement, newline) =>
  statement?.kind === 'Print' && statement.newline === newline;

const isContinue = (statement) =>
  statement?.kind === 'LoopControl' && statement.action === 'continue';

const isAssignment = (statement, name) =>
  statement?.kind === 'Assignment' &&
  statement.name === name &&
  statement.operator === '=';

function nextLineName(names) {
  let suffix = 0;
  return () => {
    let name;
    do {
      name = `utLine${suffix++}`;
    } while (names.has(neutralName(name)));
    return name;
  };
}

const lineDeclaration = (name) =>
  node('Declaration', {
    name,
    type: 'text',
    value: text(''),
    mutable: true,
  });

const assignment = (name, value) =>
  node('Assignment', { name, operator: '=', value });

const interpolation = (...parts) =>
  node('Interpolation', { parts, type: 'text' });

function partsOf(value, length) {
  return value?.kind === 'Interpolation' && value.parts.length === length
    ? value.parts
    : [];
}

function restartBranch(loop) {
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
function completeLines(loop, branch, separator) {
  const period = linePeriod(branch.condition, loop.variable);
  if (
    !period ||
    !isLineText(separator) ||
    !isBound(loop.start) ||
    !isBound(loop.end)
  ) {
    return false;
  }
  const count = loop.end.value - loop.start.value;
  const last = loop.end.value - 1;
  return (
    count > 0 &&
    last <= 999999 &&
    last % period === 0 &&
    Math.min(count, period) * (String(last).length + separator.value.length) <=
      65536
  );
}

function restartOutput(loop) {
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
    isName(term, loop.variable) &&
    completeLines(loop, branch, separator)
  ) {
    return { branch, flush, restart, term, separator };
  }
  return undefined;
}

function lowerRestartedOutput(loop, allocate) {
  const output = restartOutput(loop);
  if (!output) {
    return [loop];
  }
  const { branch, flush, restart, term, separator } = output;
  const name = allocate();
  const row = node('Name', { name, type: 'text' });
  const converted = node('Call', {
    callee: 'string',
    arguments: [term],
    type: 'text',
  });
  const value = add(row, converted);
  const whenFull = {
    ...branch,
    then: {
      ...branch.then,
      statements: [{ ...flush, value }, assignment(name, text('')), restart],
    },
  };
  const append = assignment(name, add(value, separator));
  return [
    lineDeclaration(name),
    inheritOrigin(withBody(loop, [whenFull, append]), loop),
  ];
}

export function lowerBufferedGmlLines(program) {
  const allocate = nextLineName(nameCounts(program));
  return rewrite(program, (outer) => {
    if (outer.kind === 'Block') {
      const statements = outer.statements.flatMap((loop) =>
        lowerRestartedOutput(loop, allocate)
      );
      return { ...outer, statements };
    }
    if (outer.kind !== 'CountingLoop' || outer.body.statements.length !== 2) {
      return outer;
    }
    const [inner, flush] = outer.body.statements;
    const [write] = inner.body?.statements ?? [];
    if (
      flush.kind !== 'Print' ||
      !flush.newline ||
      !isEmptyText(flush.value) ||
      write?.kind !== 'Print' ||
      write.newline ||
      inner.body.statements.length !== 1 ||
      !isBoundedLine(outer, inner, write.value)
    ) {
      return outer;
    }

    const name = allocate();
    const row = node('Name', { name, type: 'text' });
    return withBody(outer, [
      lineDeclaration(name),
      withBody(inner, [assignment(name, add(row, write.value))]),
      { ...flush, value: row },
    ]);
  });
}

export function raiseBufferedGmlLines(program, { from } = {}) {
  if (from !== 'gml') {
    return program;
  }
  const names = nameCounts(program);
  return rewrite(program, (outer) => {
    if (outer.kind === 'Block') {
      const statements = [];
      for (let index = 0; index < outer.statements.length; index += 1) {
        const statement = outer.statements[index];
        const lifted = raiseRestartedOutput(
          statement,
          outer.statements[index + 1],
          names
        );
        statements.push(lifted ?? statement);
        if (lifted) {
          index += 1;
        }
      }
      return { ...outer, statements };
    }
    if (outer.kind !== 'CountingLoop' || outer.body.statements.length !== 3) {
      return outer;
    }
    const [begin, inner, flush] = outer.body.statements;
    const { name } = begin;
    if (
      begin.kind !== 'Declaration' ||
      !isEmptyText(begin.value) ||
      names.get(neutralName(name)) !== 4 ||
      flush.kind !== 'Print' ||
      !flush.newline ||
      !isName(flush.value, name)
    ) {
      return outer;
    }
    const value = literalAppend(inner, name);
    if (!isBoundedLine(outer, inner, value)) {
      return outer;
    }
    const write = node('Print', { value, newline: false });
    return withBody(outer, [
      withBody(inner, [write]),
      { ...flush, value: { ...text(''), type: 'text' } },
    ]);
  });
}

function readFlush(branch, name, variable) {
  const [flush, clear, restart] = branch.then.statements;
  const [printedRow, printedIndex] = partsOf(flush?.value, 2);
  if (
    branch.then.statements.length !== 3 ||
    !isPrint(flush, true) ||
    !isName(printedRow, name) ||
    !isName(printedIndex, variable) ||
    !isAssignment(clear, name) ||
    !isEmptyText(clear.value) ||
    !isContinue(restart)
  ) {
    return undefined;
  }
  return {
    ...branch,
    then: {
      ...branch.then,
      statements: [{ ...flush, value: printedIndex }, restart],
    },
  };
}

function raiseRestartedOutput(begin, loop, names) {
  if (
    begin.kind !== 'Declaration' ||
    !isEmptyText(begin.value) ||
    names.get(neutralName(begin.name)) !== 5 ||
    !loop
  ) {
    return undefined;
  }
  const { name } = begin;
  const match = restartBranch(loop);
  if (!match) {
    return undefined;
  }
  const { branch, write } = match;
  const condition = readFlush(branch, name, loop.variable);
  const [row, term, separator] = partsOf(write.value, 3);
  if (
    !condition ||
    !isAssignment(write, name) ||
    !isName(row, name) ||
    !isName(term, loop.variable) ||
    !completeLines(loop, branch, separator)
  ) {
    return undefined;
  }
  const output = node('Print', {
    value: interpolation(term, separator),
    newline: false,
  });
  return inheritOrigin(withBody(loop, [condition, output]), loop);
}

function literalAppend(inner, name) {
  const statements = inner.body?.statements ?? [];
  const [append] = statements;
  if (
    statements.length !== 1 ||
    append.kind !== 'Assignment' ||
    append.name !== name ||
    append.operator !== '=' ||
    append.value.kind !== 'Interpolation' ||
    append.value.parts.length !== 2
  ) {
    return undefined;
  }
  const [row, value] = append.value.parts;
  return isName(row, name) ? value : undefined;
}
