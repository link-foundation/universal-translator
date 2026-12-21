// R(n)+R(n-1)=M(n-1). Recover exact terms from Motzkin numbers
// and use their decimal strings to check the interval arithmetic.
function reference() {
  let r = 0n,
    prev = 1n,
    current = 1n;
  const terms = ['1', '0'];
  const sizes = [];
  for (let n = 2n; n <= 10000n; n++) {
    r = current - r;
    if (n < 32n) {
      terms.push(String(r));
    }
    if ([999n, 1000n, 9999n, 10000n].includes(n)) {
      sizes.push(String(String(r).length));
    }
    [prev, current] = [
      current,
      ((2n * n + 1n) * current + (3n * n - 3n) * prev) / (n + 2n),
    ];
  }
  return [terms.join(' '), ...sizes];
}
// For digit counts, retain lower and upper bounds in units of 10^scale.
// Round outwards on every division. Report only if both bounds imply
// the same digit count. The first 32 terms use the exact recurrence.
const riordan = {
  pageid: 14397,
  revision: 417590,
  name: 'riordan',
  inputs: [
    [31, 0],
    [999, 1],
    [1000, 1],
    [9999, 1],
    [10000, 1],
  ],
  expected: reference(),
  javascript: `function riordan(n, count) {
  let a = 1;
  let b = 0;
  let highA = 1;
  let highB = 0;
  let scale = 0;
  let out = "1 0";
  for (let k = 2; k < n + 1; k++) {
    const low = Math.floor((k - 1) * (2 * b + 3 * a) / (k + 1));
    const high = Math.floor(((k - 1) * (2 * highB + 3 * highA) + k) / (k + 1));
    a = b;
    b = low;
    highA = highB;
    highB = high;
    if (count === 0) out = \`\${out} \${b}\`;
    else if (highB >= 10000000000) {
      a = Math.floor(a / 10);
      b = Math.floor(b / 10);
      highA = Math.floor((highA + 9) / 10);
      highB = Math.floor((highB + 9) / 10);
      scale++;
    }
  }
  if (count === 0) return out;
  while (b > 0) {
    b = Math.floor(b / 10);
    highB = Math.floor(highB / 10);
    scale++;
  }
  if (highB > 0) return "uncertain";
  return \`\${scale}\`;
}`,
  python: `def riordan(n, count):
    a = 1
    b = 0
    high_a = 1
    high_b = 0
    scale = 0
    out = "1 0"
    for k in range(2, n + 1):
        low = (k - 1) * (2 * b + 3 * a) // (k + 1)
        high = ((k - 1) * (2 * high_b + 3 * high_a) + k) // (k + 1)
        a = b
        b = low
        high_a = high_b
        high_b = high
        if count == 0:
            out = f"{out} {b}"
        elif high_b >= 10000000000:
            a = a // 10
            b = b // 10
            high_a = (high_a + 9) // 10
            high_b = (high_b + 9) // 10
            scale += 1
    if count == 0:
        return out
    while b > 0:
        b = b // 10
        high_b = high_b // 10
        scale += 1
    if high_b > 0:
        return "uncertain"
    return f"{scale}"`,
  go: `func riordan(n int, count int) string {
  a := 1
  b := 0
  highA := 1
  highB := 0
  scale := 0
  out := "1 0"
  for k := 2; k < n + 1; k++ {
    low := (k - 1) * (2 * b + 3 * a) / (k + 1)
    high := ((k - 1) * (2 * highB + 3 * highA) + k) / (k + 1)
    a = b
    b = low
    highA = highB
    highB = high
    if count == 0 {
      out = fmt.Sprintf("%v %v", out, b)
    } else if highB >= 10000000000 {
      a = a / 10
      b = b / 10
      highA = (highA + 9) / 10
      highB = (highB + 9) / 10
      scale++
    }
  }
  if count == 0 { return out }
  for b > 0 {
    b = b / 10
    highB = highB / 10
    scale++
  }
  if highB > 0 { return "uncertain" }
  return fmt.Sprintf("%v", scale)
}`,
  rust: `fn riordan(n: i64, count: i64) -> String {
  let mut a = 1;
  let mut b = 0;
  let mut high_a = 1;
  let mut high_b = 0;
  let mut scale = 0;
  let mut out = String::from("1 0");
  for k in 2..n + 1 {
    let low = (k - 1) * (2 * b + 3 * a) / (k + 1);
    let high = ((k - 1) * (2 * high_b + 3 * high_a) + k) / (k + 1);
    a = b;
    b = low;
    high_a = high_b;
    high_b = high;
    if count == 0 {
      out = format!("{} {}", out, b);
    } else if high_b >= 10000000000 {
      a = a / 10;
      b = b / 10;
      high_a = (high_a + 9) / 10;
      high_b = (high_b + 9) / 10;
      scale += 1;
    }
  }
  if count == 0 { return out; }
  while b > 0 {
    b = b / 10;
    high_b = high_b / 10;
    scale += 1;
  }
  if high_b > 0 { return String::from("uncertain"); }
  format!("{}", scale)
}`,
};
export const riordanBounds = [riordan];
