import { neutralName } from '../meta/names.js';
import { add, node, rewrite, text, walk } from '../meta/tree.js';

const isName = (value, name) => value?.kind === 'Name' && value.name === name;
const isEmptyText = (value) => value?.kind === 'Text' && value.value === '';
const isBound = (value) =>
  value?.kind === 'Number' &&
  Number.isSafeInteger(value.value) &&
  value.value >= 0;

// Buffer a complete line only when every iteration contributes literal
// text and the range proves the line fits in bounded memory.
function isBoundedLine(outer, inner, value) {
  if (
    inner?.kind !== 'CountingLoop' ||
    inner.step ||
    outer.variable === inner.variable ||
    !isBound(inner.start) ||
    value?.kind !== 'Text' ||
    !value.value ||
    /[\0\r\n]/u.test(value.value)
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

export function lowerBufferedGmlLines(program) {
  const names = nameCounts(program);
  let suffix = 0;
  return rewrite(program, (outer) => {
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

    let name;
    do {
      name = `utLine${suffix++}`;
    } while (names.has(neutralName(name)));
    const row = node('Name', { name, type: 'text' });
    const begin = node('Declaration', {
      name,
      type: 'text',
      value: text(''),
      mutable: true,
    });
    const append = node('Assignment', {
      name,
      operator: '=',
      value: add(row, write.value),
    });
    return withBody(outer, [
      begin,
      withBody(inner, [append]),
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
