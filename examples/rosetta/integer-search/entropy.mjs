// The task's decimal text can be packed without loss in a signed word.
// Compare the two fixed-point calculations with a floating-point oracle.
const input = '1223334444';
const probabilities = [...new Set(input)].map(
  (symbol) => [...input].filter((c) => c === symbol).length / input.length
);
const bits = probabilities.reduce((h, p) => h - p * Math.log2(p), 0);

export const entropy = {
  pageid: 9288,
  revision: 419941,
  expected: [Math.round(bits * 100000)],
  // Count occurrences of each symbol encountered, including repetitions.
  // Compute each contribution log2(10/count) by iterative squaring in Q24.
  js: `let total = 0;
const text = 1223334444;
let remaining = text;
while (remaining > 0) {
  const symbol = remaining % 10;
  let count = 0;
  let scan = text;
  while (scan > 0) {
    if (scan % 10 === symbol) {
      count++;
    }
    scan = Math.trunc(scan / 10);
  }
  let value = Math.trunc(167772160 / count);
  while (value >= 33554432) {
    total += 16777216;
    value = Math.trunc(value / 2);
  }
  for (let bit = 8388608; bit > 0; bit = Math.trunc(bit / 2)) {
    const high = Math.trunc(value / 4096);
    const low = value % 4096;
    value = high * high + Math.trunc((2 * high * low + Math.trunc(low * low / 4096)) / 4096);
    if (value >= 33554432) {
      value = Math.trunc(value / 2);
      total += bit;
    }
  }
  remaining = Math.trunc(remaining / 10);
}
const whole = Math.trunc(total / 1048576);
const rest = total % 1048576;
console.log(whole * 625 + Math.trunc((rest * 625 + 524288) / 1048576));`,
  // Compute -log2(p) once per distinct digit and weight by its frequency.
  python: `symbol = 0
total = 0
while symbol < 10:
    count = 0
    scan = 1223334444
    while scan > 0:
        digit = scan % 10
        if digit == symbol:
            count = count + 1
        scan = scan // 10
    if count > 0:
        value = count * 16777216
        value = value // 10
        cost = 0
        while value < 16777216:
            value = value * 2
            cost = cost + 16777216
        bit = 8388608
        while bit > 0:
            hi = value // 4096
            lo = value % 4096
            carry = lo * lo
            carry = carry // 4096
            cross = hi * lo
            cross = cross * 2
            cross = cross + carry
            cross = cross // 4096
            value = hi * hi
            value = value + cross
            if value > 33554431:
                cost = cost - bit
                value = value // 2
            bit = bit // 2
        share = cost * count
        total = total + share
    symbol = symbol + 1
leading = total // 1048576
leading = leading * 625
tail = total % 1048576
tail = tail * 625
tail = tail + 524288
tail = tail // 1048576
answer = leading + tail
print(answer)`,
};
