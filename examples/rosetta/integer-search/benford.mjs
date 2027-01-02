// The leading digits of F1 through F1000 are checked against exact BigInts.
function distribution() {
  const counts = Array(9).fill(0);
  let a = 1n;
  let b = 1n;
  for (let i = 0; i < 1000; i++) {
    counts[Number(String(a)[0]) - 1]++;
    [a, b] = [b, a + b];
  }
  return counts.flatMap((count, i) => [
    count,
    Math.round(Math.log10(1 + 1 / (i + 1)) * 1000),
  ]);
}

export const benford = {
  pageid: 9530,
  revision: 420134,
  expected: distribution(),
  // Rescale adjacent Fibonacci numbers together when the larger term
  // grows to nine digits. The logarithm is measured in units of 2^-14.
  js: `let denominator = 1;
for (let digit = 0; digit <= 9; digit++) {
  let ratio = 163840;
  if (digit > 0) {
    let count = 0;
    let a = 1;
    let b = 1;
    for (let index = 1; index <= 1000; index++) {
      let leading = a;
      while (leading > 9) { leading = Math.trunc(leading / 10); }
      if (leading === digit) { count++; }
      const next = a + b;
      a = b;
      b = next;
      if (b >= 100000000) {
        a = Math.trunc(a / 10);
        b = Math.trunc(b / 10);
      }
    }
    console.log(count);
    ratio = 16384 + Math.trunc(16384 / digit);
  }
  let logarithm = 0;
  while (ratio >= 32768) {
    logarithm += 16384;
    ratio = Math.trunc(ratio / 2);
  }
  for (let bit = 8192; bit > 0; bit = Math.trunc(bit / 2)) {
    ratio = Math.trunc(ratio * ratio / 16384);
    if (ratio >= 32768) {
      ratio = Math.trunc(ratio / 2);
      logarithm += bit;
    }
  }
  if (digit === 0) { denominator = logarithm; }
  if (digit > 0) {
    console.log(Math.trunc((logarithm * 1000 + Math.trunc(denominator / 2)) / denominator));
  }
}`,
  // Maintain a packed histogram in base 1001 during a single pass.
  python: `first = 0
second = 0
third = 0
previous = 0
term = 1
index = 0
while index < 1000:
    leading = term
    while leading > 9:
        leading = leading // 10
    slot = leading - 1
    slot = slot % 3
    unit = 1
    while slot > 0:
        unit = unit * 1001
        slot = slot - 1
    if leading < 4:
        first = first + unit
    if leading > 3:
        if leading < 7:
            second = second + unit
    if leading > 6:
        third = third + unit
    nextterm = previous + term
    previous = term
    term = nextterm
    if term > 999999999:
        previous = previous + 5
        previous = previous // 10
        term = term + 5
        term = term // 10
    index = index + 1
digit = 1
bucket = first
while digit <= 9:
    if digit == 4:
        bucket = second
    if digit == 7:
        bucket = third
    observed = bucket % 1001
    print(observed)
    bucket = bucket // 1001
    base = digit + 1
    value = base * 16384
    value = value // digit
    logarithm = 0
    if value == 32768:
        value = 16384
        logarithm = 16384
    weight = 8192
    while weight > 0:
        value = value * value
        value = value // 16384
        if value > 32767:
            logarithm = logarithm + weight
            value = value // 2
        weight = weight // 2
    scaled = logarithm * 1000
    scaled = scaled + 27213
    theory = scaled // 54426
    print(theory)
    digit = digit + 1`,
};
