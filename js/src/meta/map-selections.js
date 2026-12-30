import { collectionKeywords } from './names.js';

// Named query inputs denote ordered collections of string-keyed records.
// A direct lookup passes null through without invoking SQL truth or arithmetic.
export function mapProjection(projection, variable, id) {
  const row = (value) => value.kind === 'Name' && value.name === variable;
  if (projection.kind === 'ArrayLiteral') {
    return (
      !['gml', 'go', 'rust', 'kotlin', 'julia', 'r'].includes(id) &&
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

function shadowsLazy(expression, target) {
  return (
    target === 'swift@1' &&
    expression.eager === false &&
    expression.source.name === 'lazy'
  );
}

function mapInput(expression, id, target) {
  const { source, variable } = expression;
  const reserved = collectionKeywords[id].split(' ');
  if (shadowsLazy(expression, target)) {
    return false;
  }
  if (['javascript', 'typescript'].includes(id)) {
    reserved.push(
      'enum',
      'implements',
      'interface',
      'package',
      'private',
      'protected',
      'public',
      'static'
    );
  }
  if (id === 'scala' || id === 'groovy') {
    reserved.push('args');
  }
  if (id === 'gml') {
    reserved.push('undefined', 'method', 'array_map', 'struct_get');
    if (reserved.includes(variable.replaceAll('-', '_'))) {
      return false;
    }
  }
  if (id === 'go') {
    reserved.push('make', 'len', 'bool');
  }
  if (id === 'julia') {
    reserved.push('main');
  }
  if (id === 'php') {
    reserved.push('this');
  }
  return (
    source.kind === 'Name' &&
    !source.type &&
    /^[a-z][a-zA-Z0-9_]*$/u.test(source.name) &&
    /^[a-z][a-z0-9-]*$/u.test(variable) &&
    !reserved.includes(source.name) &&
    !reserved.includes(variable)
  );
}

// A SQLite rowid table models an ordered input. The host opens one cursor
// on the connection-local view when the consumer starts enumeration.
export function deferredField(expression) {
  if (expression?.kind !== 'Query' || expression.eager !== false) {
    return false;
  }
  const { source, projection, variable, condition } = expression;
  const simple = /^[A-Za-z_][A-Za-z_0-9]*$/u;
  return (
    source.kind === 'Name' &&
    !source.type &&
    simple.test(source.name) &&
    source.name.toLowerCase() !== 'ut_deferred' &&
    simple.test(variable) &&
    condition.kind === 'Boolean' &&
    condition.value &&
    projection.kind === 'Index' &&
    mapProjection(projection, variable, 'sql') &&
    projection.index.value.toLowerCase() !== '_rowid_'
  );
}

function deferredView(meta) {
  const items = meta.main?.statements.filter(
    (item) => !['Blank', 'Comment'].includes(item.kind)
  );
  return (
    !meta.functions?.length &&
    !meta.definitions?.length &&
    !meta.imports?.length &&
    items?.length === 1 &&
    items[0].kind === 'Evaluate' &&
    deferredField(items[0].expression)
  );
}

export function mapSelections(meta, target) {
  if (target === 'sql') {
    return deferredView(meta);
  }
  const id = target.split('@')[0];
  return (
    Object.hasOwn(collectionKeywords, id) &&
    (id !== 'lua' ||
      meta.main?.statements.filter((item) => item.kind === 'Evaluate')
        .length === 1) &&
    !meta.functions?.length &&
    !meta.definitions?.length &&
    !meta.imports?.length &&
    meta.main?.statements.every(
      ({ kind, expression }) =>
        ['Blank', 'Comment'].includes(kind) ||
        (kind === 'Evaluate' &&
          expression.kind === 'Query' &&
          mapInput(expression, id, target) &&
          expression.condition.kind === 'Boolean' &&
          expression.condition.value &&
          mapProjection(expression.projection, expression.variable, id))
    )
  );
}
