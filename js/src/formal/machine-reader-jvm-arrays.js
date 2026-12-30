export const jvmArrayIndex = 'jvm_array_index';

export function jvmArrayIndexProcedure() {
  return {
    name: jvmArrayIndex,
    parameterCount: 2,
    slotNames: ['index', 'length'],
    returns: true,
    comments: [],
    code: [
      ['load', 0],
      ['push', 0],
      ['compare-jump', 'greaterOrEqual', 'nonnegative'],
      ['trap'],
      ['jump', 'lower_done'],
      ['label', 'nonnegative'],
      ['label', 'lower_done'],
      ['load', 0],
      ['load', 1],
      ['compare-jump', 'less', 'valid'],
      ['trap'],
      ['jump', 'upper_done'],
      ['label', 'valid'],
      ['label', 'upper_done'],
      ['load', 0],
      ['return'],
    ],
  };
}

export const jvmArrayLength = 'jvm_array_length';

export function jvmArrayLengthProcedure() {
  return {
    name: jvmArrayLength,
    parameterCount: 1,
    slotNames: ['length'],
    returns: true,
    comments: [],
    code: [
      ['load', 0],
      ['push', 0],
      ['compare-jump', 'greaterOrEqual', 'nonnegative'],
      ['trap'],
      ['jump', 'lower_done'],
      ['label', 'nonnegative'],
      ['label', 'lower_done'],
      ['load', 0],
      ['return'],
    ],
  };
}
