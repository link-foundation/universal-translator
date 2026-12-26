import operations from '../../../data/io-operations.json' with { type: 'json' };

import systemTargets from '../../../data/system-targets.json' with { type: 'json' };

export { systemTargets };
export const ioOperations = new Map(Object.entries(operations));

export const systemRustTypes = new Map(
  [...ioOperations.values()]
    .filter(({ rustType }) => rustType)
    .map(({ result, rustType }) => [result, rustType])
);
export const systemMetaTypes = new Map([
  ...[...systemRustTypes].map(([result, rustType]) => [rustType, result]),
  ...Object.values(systemTargets).flatMap((types) =>
    Object.entries(types).map(([meta, type]) => [type, meta])
  ),
]);

export function nativeHandleType(id, meta) {
  return id === 'rust' ? systemRustTypes.get(meta) : systemTargets[id]?.[meta];
}
