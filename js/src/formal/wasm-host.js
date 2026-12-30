import { wasmLoopback } from './wasm-loopback.js';
import { wasmCollections } from './wasm-collections.js';

export function wasmArray(exports, items, encode) {
  const { memory, array_heap, allocate_array } = exports;
  const required = (array_heap.value >>> 0) + 8 * (items.length + 1);
  const extra = required - memory.buffer.byteLength;
  if (extra > 0) {
    memory.grow(Math.ceil(extra / 65536));
  }
  const offset = allocate_array(BigInt(items.length), 0n);
  const view = new DataView(memory.buffer, Number(offset), items.length * 8);
  items.forEach((value, index) => {
    view.setBigInt64(index * 8, encode(value), true);
  });
  return offset;
}

// Text-only consoles decode complete UTF-8 sequences across byte writes.
// A binary sink can instead consume the exact octets, including invalid UTF-8.
export function wasmOutput(sink, binarySink) {
  const decoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
  let pending = false;
  function flush() {
    if (pending) {
      pending = false;
      const tail = decoder.decode();
      if (tail) {
        sink(tail);
      }
    }
  }
  return {
    flush,
    write(text) {
      flush();
      sink(text);
    },
    writeByte(value) {
      const bytes = Uint8Array.of(Number(value & 255n));
      if (binarySink) {
        binarySink(bytes);
      } else {
        pending = true;
        const text = decoder.decode(bytes, { stream: true });
        if (text) {
          sink(text);
        }
      }
      return 0n;
    },
  };
}

// Both execution hosts use opaque, interned i64 handles. Keep Unicode
// scalar indexing and ordering independent of the host's UTF-16 encoding.
export function wasmValueOperations(text, intern, array, limit) {
  const word = new DataView(new ArrayBuffer(8));
  const real = (bits) => {
    word.setBigInt64(0, bits);
    return word.getFloat64(0);
  };
  const power = (base, exponent) => {
    word.setFloat64(0, base ** real(exponent));
    return word.getBigInt64(0);
  };
  const scalars = {
    text_scalar_characters: (value) => array([...text(value)]),
    text_scalar_length(value) {
      const input = text(value);
      let count = 0;
      for (let offset = 0; offset < input.length;) {
        offset += input.codePointAt(offset) > 0xffff ? 2 : 1;
        count += 1;
      }
      return BigInt(count);
    },
    text_scalar_at(value, index) {
      const input = text(value);
      if (index >= 0n && index < BigInt(input.length)) {
        let remaining = Number(index);
        for (const scalar of input) {
          if (remaining === 0) {
            return intern(scalar);
          }
          remaining -= 1;
        }
      }
      return intern('');
    },
    text_scalar_slice(value, start, end) {
      const input = text(value);
      const first = Math.max(0, Number(start));
      const last = Math.min(input.length, Number(end));
      if (last <= first) {
        return intern('');
      }
      let offset = 0;
      let begin = 0;
      let position = 0;
      for (const scalar of input) {
        if (position >= last) {
          break;
        }
        offset += scalar.length;
        if (position < first) {
          begin = offset;
        }
        position++;
      }
      return intern(input.slice(begin, offset));
    },
    text_scalar_compare(left, right) {
      const a = text(left);
      const b = text(right)[Symbol.iterator]();
      for (const scalar of a) {
        const next = b.next();
        if (next.done) {
          return 1n;
        }
        const order = scalar.codePointAt(0) - next.value.codePointAt(0);
        if (order !== 0) {
          return order < 0 ? -1n : 1n;
        }
      }
      return b.next().done ? 0n : -1n;
    },
  };
  return {
    ...scalars,
    ...wasmLoopback(text, intern, limit),
    ...wasmCollections(text, array, scalars.text_scalar_compare, limit),
    show_boolean: (value) => intern(value === 0n ? 'false' : 'true'),
    power_integer_real: (base, exponent) => power(Number(base), exponent),
    power_real: (base, exponent) => power(real(base), exponent),
    absolute_integer: (value) => (value < 0n ? -value : value),
    absolute_real: (bits) => bits & 0x7fff_ffff_ffff_ffffn,
  };
}

export function drawBelow(bound) {
  if (bound < 1n || bound > 2_147_483_647n) {
    throw new RangeError('Invalid WebAssembly random draw bound');
  }
  return BigInt(Math.floor(Math.random() * Number(bound)));
}
