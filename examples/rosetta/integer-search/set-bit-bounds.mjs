// The portable profiles have signed 32-bit arithmetic in common. Use
// four base-65536 limbs, avoiding any overflowing native intermediate.
function reference(base, width) {
  const positions = [];
  for (let value = 1n; value < 2n ** width; value *= base) {
    const bits = value.toString(2);
    positions.push(bits.length - bits.lastIndexOf('1') - 1, bits.length - 1);
  }
  return positions;
}

export const setBitBounds = {
  pageid: 8217,
  revision: 420829,
  expected: [...reference(42n, 32n), ...reference(1302n, 64n)],
  // Split each nonempty limb into halves. The least set bit is in the
  // upper half exactly when all bits in the lower half are clear.
  js: `let base = 42;
let width = 32;
while (width <= 64) {
  let a = 1;
  let b = 0;
  let c = 0;
  let d = 0;
  let overflow = 0;
  while (overflow === 0) {
    let first = width;
    let last = 0;
    for (let offset = 0; offset < width; offset += 16) {
      let limb = a;
      if (offset === 16) {
        limb = b;
      }
      if (offset === 32) {
        limb = c;
      }
      if (offset === 48) {
        limb = d;
      }
      if (limb > 0) {
        let low = offset;
        last = offset;
        let left = limb;
        let right = limb;
        let step = 8;
        while (step > 0) {
          let divisor = 2;
          if (step === 8) {
            divisor = 256;
          }
          if (step === 4) {
            divisor = 16;
          }
          if (step === 2) {
            divisor = 4;
          }
          if (left % divisor === 0) {
            left = Math.trunc(left / divisor);
            low += step;
          }
          if (right >= divisor) {
            right = Math.trunc(right / divisor);
            last += step;
          }
          step = Math.trunc(step / 2);
        }
        if (low < first) {
          first = low;
        }
      }
    }
    console.log(first);
    console.log(last);
    a *= base;
    b = b * base + Math.trunc(a / 65536);
    a %= 65536;
    c = c * base + Math.trunc(b / 65536);
    b %= 65536;
    d = d * base + Math.trunc(c / 65536);
    c %= 65536;
    overflow = Math.trunc(d / 65536);
    if (width === 32) {
      overflow = c;
    }
    d %= 65536;
  }
  base = 1302;
  width += 32;
}`,
  // Independently stream each bit, recording the first and last ones.
  python: `factor = 42
bits = 32
while bits <= 64:
    a = 1
    b = 0
    c = 0
    d = 0
    carry = 0
    while carry == 0:
        first = bits
        last = 0
        pos = 0
        part = a
        while pos < bits:
            if pos == 16:
                part = b
            if pos == 32:
                part = c
            if pos == 48:
                part = d
            bit = part % 2
            if bit == 1:
                if first == bits:
                    first = pos
                last = pos
            part = part // 2
            pos = pos + 1
        print(first)
        print(last)
        product = a * factor
        a = product % 65536
        carry = product // 65536
        product = b * factor
        product = product + carry
        b = product % 65536
        carry = product // 65536
        if bits == 64:
            product = c * factor
            product = product + carry
            c = product % 65536
            carry = product // 65536
            product = d * factor
            product = product + carry
            d = product % 65536
            carry = product // 65536
    bits = bits + 32
    factor = 1302`,
};
