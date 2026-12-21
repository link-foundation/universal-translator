// The extra high bit stores the length, including leading zeroes. The
// reference forms the code as text. Both integer programs decode it again.
function rows() {
  const values = [];
  for (let k = 0; k <= 3; k++) {
    for (let n = -10; n <= 10; n++) {
      const index = n < 0 ? -2 * n - 1 : 2 * n;
      const quotient = index >> k;
      const suffix = k ? index.toString(2).padStart(k, '0').slice(-k) : '';
      const word = `${'1'.repeat(quotient)}0${suffix}`;
      values.push(k, n, Number.parseInt(`1${word}`, 2), n);
    }
  }
  return values;
}

export const rice = {
  pageid: 20078,
  revision: 420884,
  expected: rows(),
  js: `let modulus = 1;
for (let k = 0; k <= 3; k++) {
  for (let n = -10; n <= 10; n++) {
    let index = 2 * n;
    if (n < 0) { index = 0 - index - 1; }
    const quotient = Math.trunc(index / modulus);
    let code = 1;
    for (let j = 0; j < quotient; j++) {
      code = 2 * code + 1;
    }
    code = code * 2 * modulus + index % modulus;
    console.log(k);
    console.log(n);
    console.log(code);
    let restored = code % modulus;
    let prefix = Math.trunc(code / (2 * modulus));
    while (prefix > 1) {
      restored += modulus;
      prefix = Math.trunc(prefix / 2);
    }
    let decoded = Math.trunc(restored / 2);
    if (restored % 2 === 1) { decoded = 0 - decoded - 1; }
    console.log(decoded);
  }
  modulus *= 2;
}`,
  python: `width = 0
base = 1
while width < 4:
    position = 0
    while position <= 20:
        value = position - 10
        rest = value * 2
        if value < 0:
            rest = 0 - rest
            rest = rest - 1
        scale = base * 2
        packet = scale
        while rest > 0:
            if rest < base:
                packet = packet + rest
                rest = 0
            if rest > 0:
                packet = packet * 2
                packet = packet + scale
                rest = rest - base
        print(width)
        print(value)
        print(packet)
        power = 1
        while power <= packet:
            power = power * 2
        head = power // 2
        payload = packet - head
        bit = head // 2
        unpacked = 0
        while bit <= payload:
            payload = payload - bit
            unpacked = unpacked + base
            bit = bit // 2
        unpacked = unpacked + payload
        sign = unpacked % 2
        result = unpacked // 2
        if sign == 1:
            result = 0 - result
            result = result - 1
        print(result)
        position = position + 1
    base = base * 2
    width = width + 1`,
};
