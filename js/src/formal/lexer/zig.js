// Zig's \x escapes supply individual bytes. Decode the whole literal so
// escaped UTF-8 sequences and ordinary Unicode source text can be mixed.
export function zigText(raw) {
  const encoder = new globalThis.TextEncoder();
  const bytes = [];
  const escapes = { n: '\n', r: '\r', t: '\t', '\\': '\\', '"': '"', "'": "'" };
  const parts = /[^\\]+|\\(?:x[\da-fA-F]{2}|u\{[\da-fA-F]+\}|.)/guy;
  while (parts.lastIndex < raw.length) {
    const [part] = parts.exec(raw) ?? [];
    if (part?.startsWith('\\x') && part.length === 4) {
      bytes.push(Number.parseInt(part.slice(2), 16));
      continue;
    }
    let value = part;
    if (part?.startsWith('\\u{')) {
      const codePoint = Number.parseInt(part.slice(3, -1), 16);
      if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
        throw new RangeError();
      }
      value = String.fromCodePoint(codePoint);
    } else if (part?.startsWith('\\')) {
      value = escapes[part[1]];
    }
    if (value === undefined) {
      throw new TypeError();
    }
    for (const byte of encoder.encode(value)) {
      bytes.push(byte);
    }
  }
  return new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  }).decode(Uint8Array.from(bytes));
}
