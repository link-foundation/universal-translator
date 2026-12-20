// Check successive simplex rows by repeated prefix sums. For roots
// take six places from a floating approximation, then certify the
// interval endpoints by cross multiplication in BigInt arithmetic.
function series(d) {
  const values = Array(31).fill(1);
  values[0] = 0;
  for (let i = 0; i < d; i++) {
    for (let j = 1; j <= 30; j++) {
      values[j] += values[j - 1];
    }
  }
  return values.join(' ');
}
function scaledRoot(d, x) {
  let low = 0,
    high = 6000000;
  for (let step = 0; step < 60; step++) {
    const mid = (low + high) / 2;
    let value = 1;
    for (let i = 1; i <= d; i++) {
      value *= (mid + i - 1) / i;
    }
    if (value > x) {
      high = mid;
    } else {
      low = mid;
    }
  }
  function fits(v) {
    let product = 1n,
      goal = BigInt(x);
    for (let i = 0; i < d; i++) {
      product *= BigInt(v + i * 1000000);
      goal *= BigInt((i + 1) * 1000000);
    }
    return product <= goal;
  }
  let v = Math.floor(high * 1000000);
  if (!fits(v)) {
    v--;
  }
  if (!fits(v) || fits(v + 1)) {
    throw new Error('Uncertified root');
  }
  return `${v}/1000000`;
}
const inputs = [2, 3, 4, 12].map((d) => [d, 0]);
for (const x of [7140, 21408696, 26728085384, 14545501785001]) {
  for (const d of [2, 3, 4]) {
    inputs.push([d, x]);
  }
}
// Compare the rising product of scaled factors against d! x 10^(6d).
// Base 1000 keeps even the largest intermediate below 2^53.
const simplex = {
  pageid: 18429,
  revision: 419002,
  name: 'simplex',
  inputs,
  expected: inputs.map(([d, x]) => (x ? scaledRoot(d, x) : series(d))),
  javascript: `function simplex(d, x) {
  if (x === 0) {
    let out = "0";
    let value = 1;
    for (let n = 1; n < 31; n++) {
      if (n > 1) value = Math.floor(value * (n + d - 1) / (n - 1));
      out = \`\${out} \${value}\`;
    }
    return out;
  }
  let goal = x;
  for (let f = 1; f < d + 1; f++) goal *= f;
  const target = new Array(20).fill(0);
  for (let j = 2 * d; j < 20; j++) {
    target[j] = goal % 1000;
    goal = Math.floor(goal / 1000);
  }
  let low = 0;
  let high = 6000000000000;
  while (low + 1 < high) {
    const mid = Math.floor((high + low) / 2);
    const limbs = new Array(20).fill(0);
    limbs[0] = 1;
    for (let i = 0; i < d; i++) {
      let carry = 0;
      const factor = mid + i * 1000000;
      for (let k = 0; k < 20; k++) {
        const part = limbs[k] * factor + carry;
        limbs[k] = part % 1000;
        carry = Math.floor(part / 1000);
      }
    }
    let at = 19;
    while (at > 0 && limbs[at] === target[at]) at--;
    if (limbs[at] > target[at]) high = mid;
    else low = mid;
  }
  return \`\${low}/1000000\`;
}`,
  python: `def simplex(d, x):
    if x == 0:
        out = "0"
        value = 1
        for n in range(1, 31):
            if n > 1:
                value = value * (n + d - 1) // (n - 1)
            out = f"{out} {value}"
        return out
    goal = x
    for f in range(1, d + 1):
        goal *= f
    target = [0] * 20
    for j in range(2 * d, 20):
        target[j] = goal % 1000
        goal = goal // 1000
    low = 0
    high = 6000000000000
    while low + 1 < high:
        mid = (high + low) // 2
        limbs = [0] * 20
        limbs[0] = 1
        for i in range(d):
            carry = 0
            factor = mid + i * 1000000
            for k in range(20):
                part = limbs[k] * factor + carry
                limbs[k] = part % 1000
                carry = part // 1000
        at = 19
        while at > 0 and limbs[at] == target[at]:
            at -= 1
        if limbs[at] > target[at]:
            high = mid
        else:
            low = mid
    return f"{low}/1000000"`,
  go: `func simplex(d int, x int) string {
  if x == 0 {
    out := "0"
    value := 1
    for n := 1; n < 31; n++ {
      if n > 1 { value = value * (n + d - 1) / (n - 1) }
      out = fmt.Sprintf("%v %v", out, value)
    }
    return out
  }
  goal := x
  for f := 1; f < d + 1; f++ { goal *= f }
  target := make([]int, 20)
  for j := 2 * d; j < 20; j++ {
    target[j] = goal % 1000
    goal = goal / 1000
  }
  low := 0
  high := 6000000000000
  for low + 1 < high {
    mid := (high + low) / 2
    limbs := make([]int, 20)
    limbs[0] = 1
    for i := 0; i < d; i++ {
      carry := 0
      factor := mid + i * 1000000
      for k := 0; k < 20; k++ {
        part := limbs[k] * factor + carry
        limbs[k] = part % 1000
        carry = part / 1000
      }
    }
    at := 19
    for at > 0 && limbs[at] == target[at] { at-- }
    if limbs[at] > target[at] { high = mid } else { low = mid }
  }
  return fmt.Sprintf("%v/1000000", low)
}`,
  rust: `fn simplex(d: i64, x: i64) -> String {
  if x == 0 {
    let mut out = String::from("0");
    let mut value = 1;
    for n in 1..31 {
      if n > 1 { value = value * (n + d - 1) / (n - 1); }
      out = format!("{} {}", out, value);
    }
    return out;
  }
  let mut goal = x;
  for f in 1..d + 1 { goal *= f; }
  let mut target = vec![0; 20];
  for j in 2 * d..20 {
    target[j as usize] = goal % 1000;
    goal = goal / 1000;
  }
  let mut low = 0;
  let mut high: i64 = 6000000000000;
  while low + 1 < high {
    let mid = (high + low) / 2;
    let mut limbs = vec![0; 20];
    limbs[0] = 1;
    for i in 0..d {
      let mut carry = 0;
      let factor = mid + i * 1000000;
      for k in 0..20 {
        let part = limbs[k as usize] * factor + carry;
        limbs[k as usize] = part % 1000;
        carry = part / 1000;
      }
    }
    let mut at = 19;
    while at > 0 && limbs[at as usize] == target[at as usize] { at -= 1; }
    if limbs[at as usize] > target[at as usize] { high = mid; }
    else { low = mid; }
  }
  format!("{}/1000000", low)
}`,
};
export const simplexRoots = [simplex];
