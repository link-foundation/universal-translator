import { collectionOperations } from '../meta/collections.js';
import { splitVersion } from './versions.js';

const targets = new Set(['javascript', 'typescript', 'python', 'ruby', 'rust']);

export function supportsCollections(target) {
  const { id, version } = splitVersion(target);
  return targets.has(id) && !(id === 'javascript' && version === 'es5');
}

const rustEmptyCollectionTypes = {
  map: 'std::collections::BTreeMap<String, i64>',
  stack: 'Vec<i64>',
  queue: 'std::collections::VecDeque<i64>',
};

export function rustCompoundDeclaration(
  emitter,
  { name, type, value, mutable, elementsAssigned, emptyCollection }
) {
  if (
    emitter.id !== 'rust' ||
    !['record-type', 'map', 'stack', 'queue', 'array<text>'].includes(type) ||
    !value
  ) {
    return undefined;
  }
  const annotation = emptyCollection
    ? `: ${rustEmptyCollectionTypes[type]}`
    : '';
  return `let ${mutable || elementsAssigned ? 'mut ' : ''}${name}${annotation} = ${emitter.expression(value)};`;
}

export function writeCollectionCall(emitter, expression) {
  if (expression.native && ['javascript', 'typescript'].includes(emitter.id)) {
    if (expression.operation === 'map-create') {
      return 'new Map()';
    }
    if (expression.operation === 'map-set') {
      const [receiver, key, value] = expression.arguments.map((arg) =>
        emitter.expression(arg, 9)
      );
      return `${receiver}.set(${key}, ${value})`;
    }
  }
  const contract = collectionOperations.get(expression.operation);
  if (
    !contract ||
    !expression.callee ||
    expression.arguments.length !== contract.arity
  ) {
    throw new Error(
      `Invalid common-library collection operation ${expression.operation}`
    );
  }
  const rust = emitter.id === 'rust';
  const arguments_ = expression.arguments.map((argument, index) => {
    const written = emitter.expression(argument, 9);
    if (rust && index === 0 && contract.access) {
      return `${contract.access === 'write' ? '&mut ' : '&'}${written}`;
    }
    if (rust && index === 1 && contract.key && argument.kind !== 'Text') {
      return `&${written}`;
    }
    return written;
  });
  return `${expression.callee}(${arguments_.join(', ')})`;
}
