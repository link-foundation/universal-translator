import { collectionOperations } from '../meta/collections.js';
import { splitVersion } from './versions.js';

import targets from '../../../data/collection-targets.json' with { type: 'json' };

function typedSuffix(id, operation, kind) {
  return (
    scalarSuffixes.has(kind) ||
    (['crystal', 'kova', 'blood'].includes(id) &&
      kind === 'map' &&
      (operation === 'map-get' ||
        (id !== 'crystal' && operation === 'map-set')))
  );
}
const scalarSuffixes = new Set(['text', 'real', 'boolean']);

function typedElement(target, operation) {
  const contract = collectionOperations.get(operation);
  return (
    contract?.result === 'element' ||
    (target?.typedStores && contract?.stores !== undefined)
  );
}

export function collectionName(id, expression) {
  const target = targets[id];
  const { operation, type } = expression;
  if (id === 'rust' && expression.sourceMember?.startsWith('object_map_')) {
    return `object-${operation}`;
  }
  const prefix = target?.linked === 'ut' ? 'ut-' : '';
  const contract = collectionOperations.get(operation);
  const element =
    target?.typedStores && contract?.stores !== undefined
      ? expression.arguments[contract.stores]?.type
      : type;
  return (
    prefix +
    operation +
    (target?.typed &&
    typedElement(target, operation) &&
    typedSuffix(id, operation, element)
      ? `-${element}`
      : '')
  );
}

export function readCollectionName(id, callee, operation, imported) {
  const target = targets[id];
  if (target?.linked) {
    if (!callee.startsWith(target.linked)) {
      return undefined;
    }
    if (target.linked === 'ut') {
      if (!operation.startsWith('ut-')) {
        return undefined;
      }
      operation = operation.slice(3);
    }
  } else if (!imported) {
    return undefined;
  }
  if (id === 'rust' && operation.startsWith('object-map-')) {
    return operation.slice(7);
  }
  return readTypedName(id, target, operation);
}

function readTypedName(id, target, operation) {
  if (['c', 'objc', 'java'].includes(id) && operation.endsWith('-wide')) {
    const base = operation.slice(0, -5);
    if (collectionOperations.get(base)?.result === 'element') {
      return base;
    }
  }
  if (target?.typed) {
    const index = operation.lastIndexOf('-');
    const base = operation.slice(0, index);
    if (
      typedSuffix(id, base, operation.slice(index + 1)) &&
      typedElement(target, base)
    ) {
      return base;
    }
  }
  return operation;
}

export function supportsCollections(target) {
  const { id } = splitVersion(target);
  return Object.hasOwn(targets, id);
}

const rustEmptyCollectionTypes = {
  map: 'std::collections::BTreeMap<String, i64>',
  stack: 'Vec<i64>',
  queue: 'std::collections::VecDeque<i64>',
};

export function compoundDeclaration(
  emitter,
  { name, type, value, mutable, elementsAssigned, emptyCollection }
) {
  const declaration = targets[emitter.id]?.declaration;
  if (declaration && ['map', 'stack', 'queue'].includes(type) && value) {
    return `${declaration} ${name} = ${emitter.expression(value)};`;
  }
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

function readSuffix({ syntax }, expression, contract) {
  if (contract.result !== 'element' || expression.type !== 'integer') {
    return '';
  }
  if (syntax.id === 'java' && syntax.numberSuffix === 'L') {
    return 'Wide';
  }
  if (['c', 'objc'].includes(syntax.id) && syntax.numberSuffix === 'LL') {
    return syntax.id === 'objc' ? 'Wide' : '_wide';
  }
  return '';
}

export function writeCollectionCall(emitter, expression) {
  if (
    expression.native &&
    ['javascript', 'typescript', 'rust'].includes(emitter.id)
  ) {
    if (expression.operation === 'map-create') {
      return emitter.id === 'rust'
        ? 'std::collections::BTreeMap::new()'
        : 'new Map()';
    }
    if (expression.operation === 'map-set') {
      const [receiver, key, value] = expression.arguments.map((arg) =>
        emitter.expression(arg, 9)
      );
      return `${receiver}.${emitter.id === 'rust' ? 'insert' : 'set'}(${key}, ${value})`;
    }
  }
  const prefix = emitter.runtimeOperations?.get('CollectionCall');
  if (prefix) {
    const callee = `${prefix}_${collectionName(
      emitter.syntax.id,
      expression
    ).replaceAll('-', '_')}`;
    return emitter.call({ ...expression, callee });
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
      return `${contract.access === 'write' && !expression.sourceMember?.startsWith('object_map_') ? '&mut ' : '&'}${written}`;
    }
    if (rust && index === 1 && contract.key && argument.kind !== 'Text') {
      return `&${written}`;
    }
    return written;
  });
  const suffix = readSuffix(emitter, expression, contract);
  return `${expression.callee}${suffix}(${arguments_.join(', ')})`;
}
