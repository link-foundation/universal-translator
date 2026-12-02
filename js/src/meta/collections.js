import operations from '../../../data/collection-operations.json' with { type: 'json' };

export const collectionOperations = new Map(Object.entries(operations));

const elementKey = (name) => `${name}:collection-element`;

function collectionElement(expression, scope) {
  const receiver = expression.arguments[0];
  return receiver?.kind === 'Name'
    ? scope.get(elementKey(receiver.name))
    : undefined;
}

export function bindType(scope, name, type) {
  scope.set(name, type);
  const key = elementKey(name);
  if (['map', 'stack', 'queue'].includes(type)) {
    // Child scopes share the sort of a collection from the enclosing scope.
    scope.set(key, {});
  } else {
    scope.delete(key);
  }
  return scope;
}

export function collectionResult(expression, scope) {
  const result = collectionOperations.get(expression.operation)?.result;
  return result === 'element'
    ? (collectionElement(expression, scope)?.type ?? expression.type)
    : result;
}

export function learnCollectionElement(expression, scope) {
  if (expression.kind !== 'CollectionCall') {
    return;
  }
  const binding = collectionElement(expression, scope);
  const index = collectionOperations.get(expression.operation)?.stores;
  const type = expression.arguments[index]?.type;
  if (binding && type) {
    binding.type ??= type;
  }
}
