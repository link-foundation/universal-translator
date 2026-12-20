import { withText } from './strings.mjs';
// The shared exact native integer range is ±(2^53 - 1). The digit
// operations themselves have no fixed-width cap. Compare with direct
// BigInt arithmetic, including overflow and cancellation cases.
const inputs = [
  ['+−0++0+', -436, '+−++−'],
  ['+', 1, '+'],
  ['−', 0, '+−0'],
  ['0', -1, '−'],
  ['+'.repeat(64), 8, '−'.repeat(43)],
  ['+0', 1, '+'.repeat(55)],
  ['−'.repeat(80), 0, '0'],
];
function expected([left, b, right]) {
  const decode = (s) =>
    [...s].reduce(
      (n, d) => 3n * n + (d === '+' ? 1n : d === '−' ? -1n : 0n),
      0n
    );
  const a = decode(left),
    c = decode(right);
  const result = a * (BigInt(b) - c);
  let x = result;
  let text = '';
  do {
    const digit = ((((x + 1n) % 3n) + 3n) % 3n) - 1n;
    text = '−0+'[Number(digit + 1n)] + text;
    x = (x - digit) / 3n;
  } while (x !== 0n);
  const native = (n) =>
    Number.isSafeInteger(Number(n)) ? String(n) : 'overflow';
  return [native(a), b, native(c), text, native(result)].join(' ');
}
// Convert b to signed trits, add the digitwise negation of c and
// multiply by convolution. Normalize carries after each operation.
const task = withText({
  pageid: 7991,
  revision: 419695,
  inputs,
  expected: inputs.map(expected),
  name: `balanced`,
  javascript: `function balanced(left, b, right) {
  let out = "";
  const na = ut_scalar_length(left);
  const nc = ut_scalar_length(right);
  const size = na + nc + 40;
  const a = new Array(size).fill(0);
  const c = new Array(size).fill(0);
  const diff = new Array(size).fill(0);
  const product = new Array(size).fill(0);
  for (let i = 0; i < na; i++) {
    const ch = ut_scalar_at(left, na - 1 - i);
    if (ut_scalar_compare(ch, "+") === 0) {
      a[i] = 1;
    }
    if (ut_scalar_compare(ch, "−") === 0) {
      a[i] = -1;
    }
  }
  for (let i = 0; i < nc; i++) {
    const ch = ut_scalar_at(right, nc - 1 - i);
    if (ut_scalar_compare(ch, "+") === 0) {
      c[i] = 1;
    }
    if (ut_scalar_compare(ch, "−") === 0) {
      c[i] = -1;
    }
  }
  let x = b;
  let sign = 1;
  if (x < 0) {
    x = 0 - x;
    sign = -1;
  }
  let pos = 0;
  while (x > 0) {
    const rem = x % 3;
    x = Math.floor(x / 3);
    if (rem === 2) {
      diff[pos] = 0 - sign;
      x += 1;
    } else {
      diff[pos] = rem * sign;
    }
    pos += 1;
  }
  let carry = 0;
  for (let j = 0; j < size - na; j++) {
    const total = diff[j] - c[j] + carry;
    carry = 0;
    if (total > 1) {
      carry = 1;
    }
    if (total < -1) {
      carry = -1;
    }
    diff[j] = total - 3 * carry;
    if (diff[j] !== 0) {
      for (let i = 0; i < na; i++) {
        product[i + j] += a[i] * diff[j];
      }
    }
  }
  carry = 0;
  for (let i = 0; i < size; i++) {
    const value = product[i] + carry;
    if (value < 0) {
      carry = 0 - Math.floor((1 - value) / 3);
    } else {
      carry = Math.floor((value + 1) / 3);
    }
    product[i] = value - 3 * carry;
  }
  for (let part = 0; part < 3; part++) {
    let k = size;
    let decimal = 0;
    let overflow = 0;
    let started = 0;
    while (k > 0) {
      k -= 1;
      let digit = a[k];
      if (part === 1) {
        digit = c[k];
      }
      if (part === 2) {
        digit = product[k];
        if (started === 1 || digit !== 0 || k === 0) {
          started = 1;
          if (digit === 1) {
            out += "+";
          }
          if (digit === -1) {
            out += "−";
          }
          if (digit === 0) {
            out += "0";
          }
        }
      }
      if (overflow === 0) {
        decimal = decimal * 3 + digit;
        if (decimal > 9007199254740991 || decimal < -9007199254740991) {
          overflow = 1;
        }
      }
    }
    if (part === 2) {
      out += " ";
    }
    if (overflow === 1) {
      out += "overflow";
    } else {
      out = \`\${out}\${decimal}\`;
    }
    if (part === 0) {
      out += " ";
      out = \`\${out}\${b}\`;
    }
    if (part < 2) {
      out += " ";
    }
  }
  return out;
}`,
  python: `def balanced(left, b, right):
    out = ""
    na = ut_scalar_length(left)
    nc = ut_scalar_length(right)
    size = na + nc + 40
    a = [0] * (size)
    c = [0] * (size)
    diff = [0] * (size)
    product = [0] * (size)
    for i in range(0, na):
        ch = ut_scalar_at(left, na - 1 - i)
        if ut_scalar_compare(ch, "+") == 0:
            a[i] = 1
        if ut_scalar_compare(ch, "−") == 0:
            a[i] = -1
    for i in range(0, nc):
        ch = ut_scalar_at(right, nc - 1 - i)
        if ut_scalar_compare(ch, "+") == 0:
            c[i] = 1
        if ut_scalar_compare(ch, "−") == 0:
            c[i] = -1
    x = b
    sign = 1
    if x < 0:
        x = 0 - x
        sign = -1
    pos = 0
    while x > 0:
        rem = x % 3
        x = x // 3
        if rem == 2:
            diff[pos] = 0 - sign
            x += 1
        else:
            diff[pos] = rem * sign
        pos += 1
    carry = 0
    for j in range(0, size - na):
        total = diff[j] - c[j] + carry
        carry = 0
        if total > 1:
            carry = 1
        if total < -1:
            carry = -1
        diff[j] = total - 3 * carry
        if diff[j] != 0:
            for i in range(0, na):
                product[i + j] += a[i] * diff[j]
    carry = 0
    for i in range(0, size):
        value = product[i] + carry
        if value < 0:
            carry = 0 - (1 - value) // 3
        else:
            carry = (value + 1) // 3
        product[i] = value - 3 * carry
    for part in range(0, 3):
        k = size
        decimal = 0
        overflow = 0
        started = 0
        while k > 0:
            k -= 1
            digit = a[k]
            if part == 1:
                digit = c[k]
            if part == 2:
                digit = product[k]
                if started == 1 or digit != 0 or k == 0:
                    started = 1
                    if digit == 1:
                        out += "+"
                    if digit == -1:
                        out += "−"
                    if digit == 0:
                        out += "0"
            if overflow == 0:
                decimal = decimal * 3 + digit
                if decimal > 9007199254740991 or decimal < -9007199254740991:
                    overflow = 1
        if part == 2:
            out += " "
        if overflow == 1:
            out += "overflow"
        else:
            out = f"{out}{decimal}"
        if part == 0:
            out += " "
            out = f"{out}{b}"
        if part < 2:
            out += " "
    return out`,
  go: `func balanced(left string, b int, right string) string {
  out := ""
  na := ut_scalar_length(left)
  nc := ut_scalar_length(right)
  size := na + nc + 40
  a := make([]int, size)
  c := make([]int, size)
  diff := make([]int, size)
  product := make([]int, size)
  for i := 0; i < na; i++ {
    ch := ut_scalar_at(left, na - 1 - i)
    if ut_scalar_compare(ch, "+") == 0 {
      a[i] = 1
    }
    if ut_scalar_compare(ch, "−") == 0 {
      a[i] = -1
    }
  }
  for i := 0; i < nc; i++ {
    ch := ut_scalar_at(right, nc - 1 - i)
    if ut_scalar_compare(ch, "+") == 0 {
      c[i] = 1
    }
    if ut_scalar_compare(ch, "−") == 0 {
      c[i] = -1
    }
  }
  x := b
  sign := 1
  if x < 0 {
    x = 0 - x
    sign = -1
  }
  pos := 0
  for x > 0 {
    rem := x % 3
    x = x / 3
    if rem == 2 {
      diff[pos] = 0 - sign
      x += 1
    } else {
      diff[pos] = rem * sign
    }
    pos += 1
  }
  carry := 0
  for j := 0; j < size - na; j++ {
    total := diff[j] - c[j] + carry
    carry = 0
    if total > 1 {
      carry = 1
    }
    if total < -1 {
      carry = -1
    }
    diff[j] = total - 3 * carry
    if diff[j] != 0 {
      for i := 0; i < na; i++ {
        product[i + j] += a[i] * diff[j]
      }
    }
  }
  carry = 0
  for i := 0; i < size; i++ {
    value := product[i] + carry
    if value < 0 {
      carry = 0 - (1 - value) / 3
    } else {
      carry = (value + 1) / 3
    }
    product[i] = value - 3 * carry
  }
  for part := 0; part < 3; part++ {
    k := size
    decimal := 0
    overflow := 0
    started := 0
    for k > 0 {
      k -= 1
      digit := a[k]
      if part == 1 {
        digit = c[k]
      }
      if part == 2 {
        digit = product[k]
        if started == 1 || digit != 0 || k == 0 {
          started = 1
          if digit == 1 {
            out += "+"
          }
          if digit == -1 {
            out += "−"
          }
          if digit == 0 {
            out += "0"
          }
        }
      }
      if overflow == 0 {
        decimal = decimal * 3 + digit
        if decimal > 9007199254740991 || decimal < -9007199254740991 {
          overflow = 1
        }
      }
    }
    if part == 2 {
      out += " "
    }
    if overflow == 1 {
      out += "overflow"
    } else {
      out = fmt.Sprintf("%v%v", out, decimal)
    }
    if part == 0 {
      out += " "
      out = fmt.Sprintf("%v%v", out, b)
    }
    if part < 2 {
      out += " "
    }
  }
  return out
}`,
  rust: `fn balanced(left: &str, b: i64, right: &str) -> String {
  let mut out = String::new();
  let na = ut_scalar_length(left);
  let nc = ut_scalar_length(right);
  let size = na + nc + 40;
  let mut a = vec![0; (size) as usize];
  let mut c = vec![0; (size) as usize];
  let mut diff = vec![0; (size) as usize];
  let mut product = vec![0; (size) as usize];
  for i in 0..na {
    let ch = ut_scalar_at(left, na - 1 - i);
    if ut_scalar_compare(&ch, "+") == 0 {
      a[(i) as usize] = 1;
    }
    if ut_scalar_compare(&ch, "−") == 0 {
      a[(i) as usize] = -1;
    }
  }
  for i in 0..nc {
    let ch = ut_scalar_at(right, nc - 1 - i);
    if ut_scalar_compare(&ch, "+") == 0 {
      c[(i) as usize] = 1;
    }
    if ut_scalar_compare(&ch, "−") == 0 {
      c[(i) as usize] = -1;
    }
  }
  let mut x = b;
  let mut sign = 1;
  if x < 0 {
    x = 0 - x;
    sign = -1;
  }
  let mut pos = 0;
  while x > 0 {
    let rem = x % 3;
    x = x / 3;
    if rem == 2 {
      diff[(pos) as usize] = 0 - sign;
      x += 1;
    } else {
      diff[(pos) as usize] = rem * sign;
    }
    pos += 1;
  }
  let mut carry = 0;
  for j in 0..size - na {
    let total = diff[(j) as usize] - c[(j) as usize] + carry;
    carry = 0;
    if total > 1 {
      carry = 1;
    }
    if total < -1 {
      carry = -1;
    }
    diff[(j) as usize] = total - 3 * carry;
    if diff[(j) as usize] != 0 {
      for i in 0..na {
        product[(i + j) as usize] += a[(i) as usize] * diff[(j) as usize];
      }
    }
  }
  carry = 0;
  for i in 0..size {
    let value = product[(i) as usize] + carry;
    if value < 0 {
      carry = 0 - (1 - value) / 3;
    } else {
      carry = (value + 1) / 3;
    }
    product[(i) as usize] = value - 3 * carry;
  }
  for part in 0..3 {
    let mut k = size;
    let mut decimal: i64 = 0;
    let mut overflow = 0;
    let mut started = 0;
    while k > 0 {
      k -= 1;
      let mut digit = a[(k) as usize];
      if part == 1 {
        digit = c[(k) as usize];
      }
      if part == 2 {
        digit = product[(k) as usize];
        if started == 1 || digit != 0 || k == 0 {
          started = 1;
          if digit == 1 {
            out.push_str("+");
          }
          if digit == -1 {
            out.push_str("−");
          }
          if digit == 0 {
            out.push_str("0");
          }
        }
      }
      if overflow == 0 {
        decimal = decimal * 3 + digit;
        if decimal > 9007199254740991 || decimal < -9007199254740991 {
          overflow = 1;
        }
      }
    }
    if part == 2 {
      out.push_str(" ");
    }
    if overflow == 1 {
      out.push_str("overflow");
    } else {
      out = format!("{}{}", out, decimal);
    }
    if part == 0 {
      out.push_str(" ");
      out = format!("{}{}", out, b);
    }
    if part < 2 {
      out.push_str(" ");
    }
  }
  return out;
}`,
});
export const balancedTrits = [task];
