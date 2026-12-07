import { node } from './tree.js';

const define = (capability, natural, native, arity, result) => ({
  capability,
  natural,
  native,
  arity,
  result,
});

// Positions are zero-based. Slice bounds clamp to [0, length]. An out-of-range
// item and a slice with end <= start both return empty text.
export const textOperations = {
  TextDecodeUtf8: define(
    'text-decode-utf8',
    'decode-utf8',
    'ut_decode_utf8',
    3,
    'text'
  ),
  TextUtf16Length: define(
    'text-utf16-length',
    'utf16-length',
    'ut_utf16_length',
    1,
    'integer'
  ),
  TextLength: define(
    'text-length',
    'scalar-length',
    'ut_scalar_length',
    1,
    'integer'
  ),
  TextItem: define('text-indexing', 'scalar-at', 'ut_scalar_at', 2, 'text'),
  TextSlice: define(
    'text-substring',
    'scalar-slice',
    'ut_scalar_slice',
    3,
    'text'
  ),
  TextCharacters: define(
    'text-character-iteration',
    'scalar-characters',
    'ut_scalar_characters',
    1,
    'array<text>'
  ),
  TextCompare: define(
    'text-comparison',
    'scalar-compare',
    'ut_scalar_compare',
    2,
    'integer'
  ),
};

const naturalOperations = new Map(
  Object.entries(textOperations).map(([kind, { natural }]) => [natural, kind])
);

export function textOperation(kind, args) {
  const operation = textOperations[kind];
  return operation?.arity === args.length
    ? node(kind, { arguments: args, type: operation.result })
    : undefined;
}

export const naturalTextOperation = (callee, args) =>
  textOperation(naturalOperations.get(callee), args);

export const usesNativeByteText = (language) =>
  ['c', 'cpp', 'objc'].includes(language);
