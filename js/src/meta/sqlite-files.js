// A file read must be materialized before the next write, even if a later
// statement only refers to an alias. Each binding holds one BLOB or path.
import { closedMain } from './sql-recurrence.js';

function typed(value, type, scope) {
  if (!type) {
    return false;
  }
  if (value?.kind === 'Name') {
    return scope.get(value.name) === type;
  }
  if (type === 'text') {
    return (
      value?.kind === 'Text' &&
      !['\0', '\n', '\r'].some((c) => value.value.includes(c))
    );
  }
  return (
    value?.kind === 'ReadFileBytes' &&
    value.arguments.length === 1 &&
    typed(value.arguments[0], 'text', scope)
  );
}

function writesFile(expression, scope) {
  return (
    expression.kind === 'WriteFileBytes' &&
    expression.arguments.length === 2 &&
    typed(expression.arguments[0], 'text', scope) &&
    typed(expression.arguments[1], 'array', scope)
  );
}

function isStatus(value) {
  return (
    value.kind === 'Number' &&
    Number.isSafeInteger(value.value) &&
    value.value >= 0
  );
}

export function fileOperations(statements) {
  const scope = new Map();
  let writes = 0;
  for (const item of statements) {
    const { kind, name, type, value, expression } = item;
    if (
      kind === 'Declaration' &&
      /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u.test(name) &&
      !scope.has(name) &&
      ['text', 'array'].includes(type) &&
      typed(value, type, scope)
    ) {
      scope.set(name, type);
    } else if (
      kind === 'Assignment' &&
      item.operator === '=' &&
      typed(value, scope.get(name), scope)
    ) {
      continue;
    } else if (kind === 'Evaluate' && writesFile(expression, scope)) {
      writes++;
    } else if (kind !== 'Print' || !isStatus(value)) {
      return undefined;
    }
  }
  return writes ? statements : undefined;
}

export function planFileOperations(program) {
  const imports = program.imports?.filter(
    (item) =>
      !/^import java\.(?:io\.IOException|nio\.file\.(?:Files|Paths?))$/u.test(
        item
      )
  );
  const statements = closedMain({ ...program, imports });
  return statements && !program.functions?.length
    ? fileOperations(
        statements.filter(({ kind }) => !['Blank', 'Comment'].includes(kind))
      )
    : undefined;
}
