// Private functions use i64 for integers and handles. Stack-neutral
// annotations survive wat2wasm even when debug names and comments do not.
import {
  wasmTextSignatureMarker,
  wasmTextSignatureLines,
  stripWasmTextSignature,
} from './machine-wasm-abi.js';
export const wasmHandleSignatureMarker = wasmTextSignatureMarker + 1n;
const handles = ['text', 'array', 'array<text>', 'array<real>', 'real'];
export const wasmHandleKinds = [
  'text',
  'integer array',
  'text array',
  'real array',
  'real bits',
];

export function wasmSignatureLines(typeInfo) {
  const { parameterCount, returnType, slotTypes = [] } = typeInfo;
  const entries = [];
  for (const [slot, type] of [
    returnType,
    ...slotTypes.slice(0, parameterCount),
  ].entries()) {
    const tag = handles.indexOf(type) + 1;
    if (tag) {
      entries.push([slot, tag]);
    }
  }
  if (entries.every(([, tag]) => tag === 1)) {
    return wasmTextSignatureLines(typeInfo);
  }
  const values = entries.flat();
  return [
    `i64.const ${wasmHandleSignatureMarker}`,
    'drop',
    ...[entries.length, ...values].flatMap((value) => [
      `i32.const ${value}`,
      'drop',
    ]),
  ];
}

export function stripWasmSignature(lines, type) {
  if (lines[0] !== `i64.const ${wasmHandleSignatureMarker}`) {
    return stripWasmTextSignature(lines, type);
  }
  const expected = wasmSignatureLines(type);
  return expected.every((line, index) => line === lines[index])
    ? lines.slice(expected.length)
    : lines;
}
