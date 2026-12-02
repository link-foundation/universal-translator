import operations from '../../../data/collection-operations.json' with { type: 'json' };

export const collectionOperations = new Map(Object.entries(operations));

export function collectionBinding(expression) {
  const receiver = expression.arguments[0];
  return receiver?.kind === 'Name'
    ? `${receiver.name}:collection-element`
    : undefined;
}

export function collectionResult(expression, scope) {
  const result = collectionOperations.get(expression.operation)?.result;
  return result === 'element'
    ? (scope.get(collectionBinding(expression)) ?? expression.type)
    : result;
}

export function learnCollectionElement(expression, scope) {
  if (expression.kind !== 'CollectionCall') {
    return;
  }
  const binding = collectionBinding(expression);
  const index = collectionOperations.get(expression.operation)?.stores;
  const type = expression.arguments[index]?.type;
  if (binding && type && !scope.has(binding)) {
    scope.set(binding, type);
  }
}
