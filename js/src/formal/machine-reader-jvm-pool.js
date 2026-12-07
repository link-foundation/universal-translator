// Read JVM class file fields, attributes and constants.
const maxConstants = 4096;
const supportedAttributes = {
  class: new Set(['SourceFile']),
  code: new Set(['LineNumberTable', 'LocalVariableTable']),
};

export class Reader {
  constructor(source, offset = 0, end = source.length) {
    this.source = source;
    this.offset = offset;
    this.end = end;
    this.view = new DataView(
      source.buffer,
      source.byteOffset,
      source.byteLength
    );
  }

  error(message) {
    return new Error(
      `Cannot read JVM class at byte ${this.offset}: ${message}`
    );
  }

  take(length) {
    const offset = this.offset;
    if (length > this.end - offset) {
      throw this.error('truncated field');
    }
    this.offset += length;
    return offset;
  }

  u1() {
    return this.view.getUint8(this.take(1));
  }

  u2() {
    return this.view.getUint16(this.take(2));
  }

  u4() {
    return this.view.getUint32(this.take(4));
  }

  field(length) {
    const start = this.take(length);
    return new Reader(this.source, start, start + length);
  }

  expect(actual, expected, message) {
    if (actual !== expected) {
      throw this.error(message);
    }
  }

  finish() {
    this.expect(
      this.offset,
      this.end,
      'unexpected bytes after the declared contents'
    );
  }
}

function modifiedUtf8(reader) {
  const bytes = reader.field(reader.u2());
  const decoded = [];
  while (bytes.offset < bytes.end) {
    const first = bytes.u1();
    if (first >= 1 && first <= 0x7f) {
      decoded.push(String.fromCharCode(first));
      continue;
    }
    const second = bytes.u1();
    if ((second & 0xc0) !== 0x80) {
      throw bytes.error('invalid modified UTF-8');
    }
    if ((first & 0xe0) === 0xc0) {
      const code = ((first & 0x1f) << 6) | (second & 0x3f);
      if (code === 0 || code >= 0x80) {
        decoded.push(String.fromCharCode(code));
        continue;
      }
    } else if ((first & 0xf0) === 0xe0) {
      const third = bytes.u1();
      const code =
        ((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (third & 0x3f);
      if ((third & 0xc0) === 0x80 && code >= 0x800) {
        decoded.push(String.fromCharCode(code));
        continue;
      }
    }
    throw bytes.error('invalid modified UTF-8');
  }
  const text = decoded.join('');
  if (/[\uD800-\uDFFF]/u.test(text)) {
    throw bytes.error('unpaired UTF-16 surrogate');
  }
  return text;
}

export function readPool(reader) {
  const count = reader.u2();
  if (!count || count > maxConstants) {
    throw reader.error('unsupported constant pool length');
  }
  const pool = Array(count);
  for (let index = 1; index < count; index += 1) {
    const tag = reader.u1();
    switch (tag) {
      case 1:
        pool[index] = [tag, modifiedUtf8(reader)];
        break;
      case 3:
        pool[index] = [tag, BigInt.asIntN(32, BigInt(reader.u4()))];
        break;
      case 5:
      case 6: {
        const offset = reader.take(8);
        const value =
          tag === 5
            ? reader.view.getBigInt64(offset)
            : reader.view.getFloat64(offset);
        pool[index] = [tag, value];
        index += 1;
        if (index >= count) {
          throw reader.error(
            'missing second constant pool entry for a category 2 constant'
          );
        }
        break;
      }
      case 7:
      case 8:
        pool[index] = [tag, reader.u2()];
        break;
      case 9:
      case 10:
      case 12:
        pool[index] = [tag, reader.u2(), reader.u2()];
        break;
      default:
        throw reader.error(`unsupported constant pool tag ${tag}`);
    }
  }
  return pool;
}

export const constant = (reader, pool, index, ...tags) => {
  const entry = pool[index];
  if (!entry || !tags.includes(entry[0])) {
    throw reader.error(`invalid constant pool reference ${index}`);
  }
  return entry;
};
export const text = (reader, pool, index) =>
  constant(reader, pool, index, 1)[1];
export const className = (reader, pool, index) =>
  text(reader, pool, constant(reader, pool, index, 7)[1]);

// The native launcher needs only this_class and accepts code outside the
// translator's instruction subset, so skip the values of other constants.
const nativeConstantWidths = new Map([
  [3, 4], // Integer
  [4, 4], // Float
  [5, 8], // Long
  [6, 8], // Double
  [8, 2], // String
  [9, 4], // Fieldref
  [10, 4], // Methodref
  [11, 4], // InterfaceMethodref
  [12, 4], // NameAndType
  [15, 3], // MethodHandle
  [16, 2], // MethodType
  [17, 4], // Dynamic
  [18, 4], // InvokeDynamic
  [19, 2], // Module
  [20, 2], // Package
]);

function nativeNamePool(reader) {
  const count = reader.u2();
  const pool = Array(count);
  for (let index = 1; index < count; index += 1) {
    const tag = reader.u1();
    if (tag === 1) {
      pool[index] = [tag, reader.offset];
      reader.take(reader.u2());
    } else if (tag === 7) {
      pool[index] = [tag, reader.u2()];
    } else {
      const width = nativeConstantWidths.get(tag);
      if (!width) {
        throw reader.error(`unknown constant pool tag ${tag}`);
      }
      reader.take(width);
      if (width === 8) {
        index += 1;
        if (index >= count) {
          throw reader.error('missing second constant pool entry');
        }
      }
    }
  }
  return pool;
}

export function jvmClassEntryPoint(source) {
  const reader = new Reader(source);
  reader.expect(reader.u4(), 0xcafebabe, 'invalid class file signature');
  reader.take(4); // minor_version and major_version
  const pool = nativeNamePool(reader);
  reader.take(2); // access_flags
  const [, nameIndex] = constant(reader, pool, reader.u2(), 7);
  const [, offset] = constant(reader, pool, nameIndex, 1);
  const name = modifiedUtf8(new Reader(source, offset));
  const segments = name.split('/');
  if (
    /^[-@]/u.test(name) ||
    segments.some((part) => !part || /[.[;"*:<>?\\|\p{Cc}]/u.test(part))
  ) {
    throw reader.error('invalid native class name');
  }
  return segments;
}

export function member(reader, pool, tag) {
  const [, owner, nameAndType] = constant(reader, pool, reader.u2(), tag);
  const [, name, descriptor] = constant(reader, pool, nameAndType, 12);
  return [
    className(reader, pool, owner),
    text(reader, pool, name),
    text(reader, pool, descriptor),
  ];
}

export function attributes(reader, pool, read) {
  const count = reader.u2();
  if (count > 16) {
    throw reader.error('too many attributes');
  }
  const seen = new Set();
  for (let index = 0; index < count; index += 1) {
    const name = text(reader, pool, reader.u2());
    const body = reader.field(reader.u4());
    if (seen.has(name)) {
      throw body.error(`duplicate attribute ${name}`);
    }
    seen.add(name);
    read(body, name);
    body.finish();
  }
}

export function debugAttribute(body, name, pool, location) {
  if (!supportedAttributes[location].has(name)) {
    throw body.error(`unsupported ${location} attribute ${name}`);
  }
  if (name === 'SourceFile') {
    text(body, pool, body.u2());
    return;
  }
  const count = body.u2();
  const entrySize = name === 'LineNumberTable' ? 4 : 10;
  body.take(count * entrySize);
}
