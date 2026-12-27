// Consecutive insertions without a line break are one line for line-oriented
// targets and readers. Only simple scalar reads can cross a write. Calls,
// arithmetic, comments, and all other statements end the group.
import { rewrite, text } from '../meta/tree.js';
import {
  combineOrigins,
  inheritOrigin,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';
import { partsToValue } from './print-rules.js';

function pure(field) {
  return (
    field.kind === 'Text' ||
    (field.kind === 'Number' &&
      field.type === 'integer' &&
      Number.isSafeInteger(field.value)) ||
    (field.kind === 'Name' && ['integer', 'text'].includes(field.type))
  );
}

function parts(item) {
  return item.value.kind === 'Interpolation' ? item.value.parts : [item.value];
}

function join(items, to) {
  const fields = items.flatMap(parts);
  // Bash reads a literal integer in a format string as part of the text.
  const value = partsToValue(
    fields.map((field) =>
      to === 'bash' && field.kind === 'Number'
        ? inheritOrigin(text(String(field.value)), field)
        : field
    )
  );
  const origin = combineOrigins(items.map(sourceOrigin));
  const typed = withOrigin({ ...value, type: value.type ?? 'text' }, origin);
  return withOrigin({ ...items.at(-1), value: typed }, origin);
}

function lines(statements, to) {
  const result = [];
  let pending = [];
  function flush() {
    if (pending.length) {
      result.push(pending.length === 1 ? pending[0] : join(pending, to));
      pending = [];
    }
  }
  for (const item of statements) {
    if (item.kind !== 'Print' || !parts(item).every(pure)) {
      flush();
      result.push(item);
    } else {
      pending.push(item);
      if (item.newline) {
        flush();
      }
    }
  }
  flush();
  return result;
}

export function lowerCppStreams(program, to) {
  if (to === 'cpp' || !program.imports?.includes('#include <iostream>')) {
    return program;
  }
  return rewrite(program, (item) =>
    item.kind === 'Block'
      ? { ...item, statements: lines(item.statements, to) }
      : item
  );
}
