// Modes select superfactorial, hyperfactorial, alternating,
// exponential and inverse factorials. Verify decimal multiplication
// against direct BigInt products, signed sums and power towers.
function factorial(n) {
  return n ? BigInt(n) * factorial(n - 1) : 1n;
}
function expected([mode, n]) {
  if (mode === 4) {
    for (let k = 0; factorial(k) <= n; k++) {
      if (factorial(k) === BigInt(n)) {
        return String(k);
      }
    }
    return 'undefined';
  }
  let result = mode === 2 ? 0n : 1n;
  for (let i = 1; i <= n; i++) {
    if (mode === 0) {
      result *= factorial(i);
    }
    if (mode === 1) {
      result *= BigInt(i) ** BigInt(i);
    }
    if (mode === 2) {
      result += (n - i) % 2 ? -factorial(i) : factorial(i);
    }
    if (mode === 3) {
      result = BigInt(i) ** result;
    }
  }
  return String(result);
}
const inputs = [10, 10, 10, 5].flatMap((len, mode) =>
  Array.from({ length: len }, (_, i) => [mode, i])
);
for (let i = 0; i <= 10; i++) {
  if (i !== 1) {
    inputs.push([4, Number(factorial(i))]);
  }
}
inputs.push([4, 119]);
const task = {
  pageid: 13492,
  revision: 420897,
  inputs,
  expected: inputs.map(expected),
  name: `special`,
  javascript: `function special(mode, n) {
  let out = "";
  if (mode < 2) {
    const digits = new Array(40).fill(0);
    digits[0] = 1;
    let length = 1;
    for (let i = 1; i < n + 1; i++) {
      for (let j = 1; j < i + 1; j++) {
        let factor = j;
        if (mode === 1) {
          factor = i;
        }
        let carry = 0;
        for (let k = 0; k < length; k++) {
          const value = digits[k] * factor + carry;
          digits[k] = value % 10;
          carry = Math.floor(value / 10);
        }
        if (carry > 0) {
          digits[length] = carry;
          length += 1;
        }
      }
    }
    while (length > 0) {
      length -= 1;
      const digit = digits[length];
      out = \`\${out}\${digit}\`;
    }
  }
  if (mode === 2) {
    let product = 1;
    let alt = 0;
    for (let k = 1; k < n + 1; k++) {
      product = product * k;
      alt = product - alt;
    }
    out = \`\${out}\${alt}\`;
  }
  if (mode === 3) {
    let tower = 1;
    for (let k = 1; k < n + 1; k++) {
      let times = tower;
      tower = 1;
      while (times > 0) {
        tower = tower * k;
        times -= 1;
      }
    }
    out = \`\${out}\${tower}\`;
  }
  if (mode === 4) {
    let rest = n;
    let divisor = 1;
    while (rest > 1 && rest % divisor === 0) {
      rest = Math.floor(rest / divisor);
      divisor += 1;
    }
    if (rest === 1) {
      const index = divisor - 1;
      out = \`\${out}\${index}\`;
    } else {
      out += "undefined";
    }
  }
  return out;
}`,
  python: `def special(mode, n):
    out = ""
    if mode < 2:
        digits = [0] * (40)
        digits[0] = 1
        length = 1
        for i in range(1, n + 1):
            for j in range(1, i + 1):
                factor = j
                if mode == 1:
                    factor = i
                carry = 0
                for k in range(0, length):
                    value = digits[k] * factor + carry
                    digits[k] = value % 10
                    carry = value // 10
                if carry > 0:
                    digits[length] = carry
                    length += 1
        while length > 0:
            length -= 1
            digit = digits[length]
            out = f"{out}{digit}"
    if mode == 2:
        product = 1
        alt = 0
        for k in range(1, n + 1):
            product = product * k
            alt = product - alt
        out = f"{out}{alt}"
    if mode == 3:
        tower = 1
        for k in range(1, n + 1):
            times = tower
            tower = 1
            while times > 0:
                tower = tower * k
                times -= 1
        out = f"{out}{tower}"
    if mode == 4:
        rest = n
        divisor = 1
        while rest > 1 and rest % divisor == 0:
            rest = rest // divisor
            divisor += 1
        if rest == 1:
            index = divisor - 1
            out = f"{out}{index}"
        else:
            out += "undefined"
    return out`,
  go: `func special(mode int, n int) string {
  out := ""
  if mode < 2 {
    digits := make([]int, 40)
    digits[0] = 1
    length := 1
    for i := 1; i < n + 1; i++ {
      for j := 1; j < i + 1; j++ {
        factor := j
        if mode == 1 {
          factor = i
        }
        carry := 0
        for k := 0; k < length; k++ {
          value := digits[k] * factor + carry
          digits[k] = value % 10
          carry = value / 10
        }
        if carry > 0 {
          digits[length] = carry
          length += 1
        }
      }
    }
    for length > 0 {
      length -= 1
      digit := digits[length]
      out = fmt.Sprintf("%v%v", out, digit)
    }
  }
  if mode == 2 {
    product := 1
    alt := 0
    for k := 1; k < n + 1; k++ {
      product = product * k
      alt = product - alt
    }
    out = fmt.Sprintf("%v%v", out, alt)
  }
  if mode == 3 {
    tower := 1
    for k := 1; k < n + 1; k++ {
      times := tower
      tower = 1
      for times > 0 {
        tower = tower * k
        times -= 1
      }
    }
    out = fmt.Sprintf("%v%v", out, tower)
  }
  if mode == 4 {
    rest := n
    divisor := 1
    for rest > 1 && rest % divisor == 0 {
      rest = rest / divisor
      divisor += 1
    }
    if rest == 1 {
      index := divisor - 1
      out = fmt.Sprintf("%v%v", out, index)
    } else {
      out += "undefined"
    }
  }
  return out
}`,
  rust: `fn special(mode: i64, n: i64) -> String {
  let mut out = String::new();
  if mode < 2 {
    let mut digits = vec![0; (40) as usize];
    digits[(0) as usize] = 1;
    let mut length = 1;
    for i in 1..n + 1 {
      for j in 1..i + 1 {
        let mut factor = j;
        if mode == 1 {
          factor = i;
        }
        let mut carry = 0;
        for k in 0..length {
          let value = digits[(k) as usize] * factor + carry;
          digits[(k) as usize] = value % 10;
          carry = value / 10;
        }
        if carry > 0 {
          digits[(length) as usize] = carry;
          length += 1;
        }
      }
    }
    while length > 0 {
      length -= 1;
      let digit = digits[(length) as usize];
      out = format!("{}{}", out, digit);
    }
  }
  if mode == 2 {
    let mut product = 1;
    let mut alt = 0;
    for k in 1..n + 1 {
      product = product * k;
      alt = product - alt;
    }
    out = format!("{}{}", out, alt);
  }
  if mode == 3 {
    let mut tower = 1;
    for k in 1..n + 1 {
      let mut times = tower;
      tower = 1;
      while times > 0 {
        tower = tower * k;
        times -= 1;
      }
    }
    out = format!("{}{}", out, tower);
  }
  if mode == 4 {
    let mut rest = n;
    let mut divisor = 1;
    while rest > 1 && rest % divisor == 0 {
      rest = rest / divisor;
      divisor += 1;
    }
    if rest == 1 {
      let index = divisor - 1;
      out = format!("{}{}", out, index);
    } else {
      out.push_str("undefined");
    }
  }
  return out;
}`,
};
export const specialProducts = [task];
