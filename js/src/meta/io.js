import operations from '../../../data/io-operations.json' with { type: 'json' };

export const ioOperations = new Map(Object.entries(operations));

export const systemRustTypes = new Map(
  [...ioOperations.values()]
    .filter(({ rustType }) => rustType)
    .map(({ result, rustType }) => [result, rustType])
);
export const systemMetaTypes = new Map(
  [...systemRustTypes].map(([result, rustType]) => [rustType, result])
);
