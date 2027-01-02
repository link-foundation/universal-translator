// JavaScript bitwise operators on Number use 32-bit words. Test the
// upper half of each remaining interval, including bit 31 via >>>.
function top(word) {
  let index = 0;
  if (word >>> 16) {
    word >>>= 16;
    index |= 16;
  }
  if (word >>> 8) {
    word >>>= 8;
    index |= 8;
  }
  if (word >>> 4) {
    word >>>= 4;
    index |= 4;
  }
  if (word >>> 2) {
    word >>>= 2;
    index |= 2;
  }
  return index | (word >>> 1);
}

// A BigInt width need not be a power of two. Keep an inclusive interval.
function longTop(word, width) {
  let low = 0n;
  let high = BigInt(width) - 1n;
  while (low < high) {
    const mid = (low + high + 1n) >> 1n;
    if (word >> mid) {
      low = mid;
    } else {
      high = mid - 1n;
    }
  }
  return Number(low);
}

function index(value, width, least) {
  if (!Number.isSafeInteger(width) || width < 1) {
    throw new RangeError('Expected a positive bit width');
  }
  if (typeof value === 'bigint') {
    if (value <= 0n || value >> BigInt(width)) {
      throw new RangeError('Value must be positive and fit its word');
    }
    return longTop(least ? value & -value : value, width);
  }
  if (
    width !== 32 ||
    !Number.isInteger(value) ||
    value <= 0 ||
    value > 0xffffffff
  ) {
    throw new RangeError('Expected a positive unsigned 32-bit word');
  }
  return top(least ? value & -value : value);
}

// Left numbering starts at the most significant end, right numbering
// at the least significant end. The right indices are the bit exponents.
export const rlwb = (value, width = 32) => index(value, width, true);
export const rupb = (value, width = 32) => index(value, width, false);
export const lwb = (value, width = 32) => width - 1 - rupb(value, width);
export const upb = (value, width = 32) => width - 1 - rlwb(value, width);

if (import.meta.main) {
  for (let value = 1; value <= 0xffffffff; value *= 42) {
    console.log(rlwb(value));
    console.log(rupb(value));
  }
  for (let value = 1n; value >> 64n === 0n; value *= 1302n) {
    console.log(rlwb(value, 64));
    console.log(rupb(value, 64));
  }
}
