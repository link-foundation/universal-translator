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
export const runtimeOperations = {
  ParseIntegerRadix: define(
    'parse-integer-radix',
    'parse-integer-radix',
    'ut_parse_integer_radix',
    2,
    'integer'
  ),
  FormatIntegerRadix: define(
    'format-integer-radix',
    'format-integer-radix',
    'ut_format_integer_radix',
    2,
    'text'
  ),
  ReadByte: define('byte-input', 'read-byte', 'ut_read_byte', 0, 'integer'),
  WriteByte: define('byte-output', 'write-byte', 'ut_write_byte', 1, 'nothing'),
  RandomBelow: define(
    'random-below',
    'random-below',
    'ut_random_below',
    1,
    'integer'
  ),
  DecodeFloat64LE: define(
    'binary64-decode',
    'decode-binary64-le',
    'ut_decode_binary64_le',
    2,
    'real'
  ),
  EncodeFloat64LE: define(
    'binary64-encode',
    'encode-binary64-le',
    'ut_encode_binary64_le',
    1,
    'array'
  ),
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
  TextUtf8Length: define(
    'text-utf8-length',
    'utf8-length',
    'ut_utf8_length',
    1,
    'integer'
  ),
  TextUtf8Byte: define(
    'text-utf8-byte',
    'utf8-byte',
    'ut_utf8_byte',
    2,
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
  Object.entries(runtimeOperations).map(([kind, { natural }]) => [
    natural,
    kind,
  ])
);

export function runtimeOperation(kind, args) {
  const operation = runtimeOperations[kind];
  return operation?.arity === args.length &&
    (kind !== 'RandomBelow' || isRandomBound(args[0]))
    ? node(kind, { arguments: args, type: operation.result })
    : undefined;
}

export const isRandomBound = (value) =>
  value?.kind === 'Number' &&
  value.type !== 'real' &&
  Number.isInteger(value.value) &&
  value.value >= 1 &&
  value.value <= 2_147_483_647;

export const naturalRuntimeOperation = (callee, args) =>
  runtimeOperation(naturalOperations.get(callee), args);

export const usesNativeByteText = (language) =>
  ['c', 'cpp', 'objc'].includes(language);
