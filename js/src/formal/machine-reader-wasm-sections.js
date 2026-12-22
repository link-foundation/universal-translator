const maxItems = 256;
const decoder = new globalThis.TextDecoder('utf-8', {
  fatal: true,
  ignoreBOM: true,
});
class BinaryReader {
  constructor(source, start = 0, end = source.length) {
    this.source = source;
    this.offset = start;
    this.end = end;
  }

  error(message) {
    return new Error(
      `Cannot read WebAssembly at byte ${this.offset}: ${message}`
    );
  }

  byte() {
    if (this.offset >= this.end) {
      throw this.error('unexpected end of input');
    }
    return this.source[this.offset++];
  }

  takeIf(value) {
    if (this.offset < this.end && this.source[this.offset] === value) {
      this.offset += 1;
      return true;
    }
    return false;
  }

  fork() {
    return new BinaryReader(this.source, this.offset, this.end);
  }

  leb(bits, signed = false) {
    let value = 0n;
    for (let shift = 0; shift < bits; shift += 7) {
      const byte = this.byte();
      value |= BigInt(byte & 0x7f) << BigInt(shift);
      if ((byte & 0x80) === 0) {
        if (signed && byte & 0x40) {
          value -= 1n << BigInt(shift + 7);
        }
        const bounded = signed
          ? BigInt.asIntN(bits, value)
          : BigInt.asUintN(bits, value);
        if (value !== bounded) {
          break;
        }
        return value;
      }
    }
    throw this.error(
      `invalid ${signed ? 'signed' : 'unsigned'} LEB128 integer`
    );
  }

  uint() {
    return Number(this.leb(32));
  }

  address() {
    return Number(BigInt.asUintN(32, this.leb(32, true)));
  }

  real() {
    if (this.end - this.offset < 8) {
      throw this.error('truncated f64 constant');
    }
    const view = new DataView(
      this.source.buffer,
      this.source.byteOffset + this.offset,
      8
    );
    this.offset += 8;
    const value = view.getFloat64(0, true);
    if (!Number.isFinite(value)) {
      throw this.error('non-finite f64 constant is unsupported');
    }
    return value;
  }

  expect(value, message) {
    if (this.byte() !== value) {
      throw this.error(message);
    }
  }

  vector(read) {
    const count = this.uint();
    if (count > maxItems || count > this.end - this.offset) {
      throw this.error('invalid or unsupported vector length');
    }
    return Array.from({ length: count }, read);
  }

  slice() {
    const length = this.uint();
    const end = this.offset + length;
    if (end > this.end) {
      throw this.error('truncated length-delimited field');
    }
    const reader = new BinaryReader(this.source, this.offset, end);
    this.offset = end;
    return reader;
  }

  name() {
    const field = this.slice();
    try {
      return decoder.decode(this.source.subarray(field.offset, field.end));
    } catch {
      throw field.error('invalid UTF-8 name');
    }
  }

  finish() {
    if (this.offset !== this.end) {
      throw this.error('unexpected bytes after the declared contents');
    }
  }
}

function sections(reader) {
  const result = new Map();
  let previous = 0;
  while (reader.offset < reader.end) {
    const id = reader.byte();
    const content = reader.slice();
    if (id === 0) {
      content.name();
      continue;
    }
    if (id <= previous || ![1, 2, 3, 4, 5, 6, 7, 10, 11].includes(id)) {
      throw content.error(`unsupported or out-of-order section ${id}`);
    }
    result.set(id, content);
    previous = id;
  }
  return result;
}

function readVector(reader, read) {
  if (!reader) {
    return [];
  }
  const values = reader.vector(() => read(reader));
  reader.finish();
  return values;
}

export { maxItems, BinaryReader, sections, readVector };
