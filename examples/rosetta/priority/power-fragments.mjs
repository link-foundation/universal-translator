// Exhaust the one- and two-digit queries against BigInt exponentiation.
// A base of zero selects k^k for positive k. Fixed base six starts at k=0.
function find([target, base]) {
  for (let k = base ? 0 : 1; ; k++) {
    const power = BigInt(base || k) ** BigInt(k);
    if (String(power).includes(String(target))) {
      return [target, k, power].join(' ');
    }
  }
}
const sources = {
  name: 'findPower',
  javascript: `function findPower(target, base) {
  let k = 0;
  if (base === 0) k = 1;
  let found = 0;
  let out = "";
  while (found === 0) {
    let factor = base;
    if (factor === 0) factor = k;
    const digits = new Array(2 * k + 1).fill(0);
    digits[0] = 1;
    let size = 1;
    for (let i = 0; i < k; i++) {
      let carry = 0;
      for (let j = 0; j < size; j++) {
        const v = digits[j] * factor + carry;
        digits[j] = v % 10;
        carry = Math.floor(v / 10);
      }
      while (carry > 0) {
        digits[size] = carry % 10;
        size++;
        carry = Math.floor(carry / 10);
      }
    }
    out = \`\${target} \${k} \`;
    let previous = -1;
    while (size > 0) {
      size--;
      const d = digits[size];
      if (target === d || (target >= 10 && target === previous * 10 + d)) found = 1;
      previous = d;
      out = \`\${out}\${d}\`;
    }
    k++;
  }
  return out;
}`,
  python: `def findPower(target, base):
    k = 0
    if base == 0:
        k = 1
    found = 0
    out = ""
    while found == 0:
        factor = base
        if factor == 0:
            factor = k
        digits = [0] * (2 * k + 1)
        digits[0] = 1
        size = 1
        for i in range(k):
            carry = 0
            for j in range(size):
                v = digits[j] * factor + carry
                digits[j] = v % 10
                carry = v // 10
            while carry > 0:
                digits[size] = carry % 10
                size += 1
                carry = carry // 10
        out = f"{target} {k} "
        previous = -1
        while size > 0:
            size -= 1
            d = digits[size]
            if target == d or (target >= 10 and target == previous * 10 + d):
                found = 1
            previous = d
            out = f"{out}{d}"
        k += 1
    return out`,
  go: `func findPower(target int, base int) string {
  k := 0
  if base == 0 { k = 1 }
  found := 0
  out := ""
  for found == 0 {
    factor := base
    if factor == 0 { factor = k }
    digits := make([]int, 2 * k + 1)
    digits[0] = 1
    size := 1
    for i := 0; i < k; i++ {
      carry := 0
      for j := 0; j < size; j++ {
        v := digits[j] * factor + carry
        digits[j] = v % 10
        carry = v / 10
      }
      for carry > 0 {
        digits[size] = carry % 10
        size++
        carry = carry / 10
      }
    }
    out = fmt.Sprintf("%v %v ", target, k)
    previous := -1
    for size > 0 {
      size--
      d := digits[size]
      if target == d || (target >= 10 && target == previous * 10 + d) { found = 1 }
      previous = d
      out = fmt.Sprintf("%v%v", out, d)
    }
    k++
  }
  return out
}`,
  rust: `fn findPower(target: i64, base: i64) -> String {
  let mut k = 0;
  if base == 0 { k = 1; }
  let mut found = 0;
  let mut out = String::new();
  while found == 0 {
    let mut factor = base;
    if factor == 0 { factor = k; }
    let mut digits = vec![0; (2 * k + 1) as usize];
    digits[0] = 1;
    let mut size = 1;
    for _i in 0..k {
      let mut carry = 0;
      for j in 0..size {
        let v = digits[j as usize] * factor + carry;
        digits[j as usize] = v % 10;
        carry = v / 10;
      }
      while carry > 0 {
        digits[size as usize] = carry % 10;
        size += 1;
        carry = carry / 10;
      }
    }
    out = format!("{} {} ", target, k);
    let mut previous = -1;
    while size > 0 {
      size -= 1;
      let d = digits[size as usize];
      if target == d || (target >= 10 && target == previous * 10 + d) { found = 1; }
      previous = d;
      out = format!("{}{}", out, d);
    }
    k += 1;
  }
  out
}`,
};
const queries = (length, base) => {
  const inputs = Array.from({ length }, (_, i) => [i, base]);
  return { inputs, expected: inputs.map(find), ...sources };
};
const six = { pageid: 13569, revision: 420763, ...queries(22, 6) };
const self = { pageid: 13582, revision: 420670, ...queries(51, 0) };
export const powerFragments = [six, self];
