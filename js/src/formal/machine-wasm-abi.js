// The host ABI uses i64 for text handles. Private functions carry a
// stack-neutral signature annotation that also survives plain wat2wasm.
export const wasmTextSignatureMarker = -(2n ** 63n);

function textSignature(parameterCount, returnType, slotTypes = []) {
  const entries = returnType === 'text' ? [0] : [];
  for (let slot = 0; slot < parameterCount; slot += 1) {
    if (slotTypes[slot] === 'text') {
      entries.push(slot + 1);
    }
  }
  return entries;
}

export function wasmTextSignatureLines({
  parameterCount,
  returnType,
  slotTypes,
}) {
  const entries = textSignature(parameterCount, returnType, slotTypes);
  return entries.length
    ? [
        `i64.const ${wasmTextSignatureMarker}`,
        'drop',
        ...[entries.length, ...entries].flatMap((value) => [
          `i32.const ${value}`,
          'drop',
        ]),
      ]
    : [];
}

export function stripWasmTextSignature(lines, type) {
  const expected = wasmTextSignatureLines(type);
  return expected.every((line, index) => line === lines[index])
    ? lines.slice(expected.length)
    : lines;
}
