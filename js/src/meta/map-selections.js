import { collectionKeywords } from './names.js';

// Named query inputs denote ordered collections of string-keyed records.
// A direct lookup passes null through without invoking SQL truth or arithmetic.
export function mapProjection(projection, variable, id) {
  const row = (value) => value.kind === 'Name' && value.name === variable;
  if (projection.kind === 'ArrayLiteral') {
    return (
      id !== 'kotlin' &&
      projection.elements.length > 0 &&
      projection.elements.every((item) => mapProjection(item, variable, id))
    );
  }
  return (
    row(projection) ||
    (projection.kind === 'Index' &&
      row(projection.array) &&
      projection.index.kind === 'Text' &&
      /^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(projection.index.value))
  );
}

function mapInput(expression, id) {
  const { source, variable } = expression;
  const reserved = collectionKeywords[id].split(' ');
  return (
    source.kind === 'Name' &&
    !source.type &&
    /^[a-z][a-zA-Z0-9_]*$/u.test(source.name) &&
    /^[a-z][a-z0-9-]*$/u.test(variable) &&
    !reserved.includes(source.name) &&
    !reserved.includes(variable)
  );
}

export function mapSelections(meta, target) {
  const id = target.split('@')[0];
  return (
    ['ruby', 'kotlin', 'swift'].includes(id) &&
    target !== 'swift@1' &&
    !meta.functions?.length &&
    !meta.definitions?.length &&
    !meta.imports?.length &&
    meta.main?.statements.every(
      ({ kind, expression }) =>
        ['Blank', 'Comment'].includes(kind) ||
        (kind === 'Evaluate' &&
          expression.kind === 'Query' &&
          mapInput(expression, id) &&
          expression.condition.kind === 'Boolean' &&
          expression.condition.value &&
          mapProjection(expression.projection, expression.variable, id))
    )
  );
}
