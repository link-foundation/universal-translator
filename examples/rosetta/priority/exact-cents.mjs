// Inputs are quantities, prices in cents, and a rate in basis
// points. Each row of six little-endian base-10000 groups is an
// exact cent amount. Round the tax half up when discarding the
// low group, then add it to the subtotal. Verify with BigInt.
const inputs = [
  [4000000000000000, 550, 2, 286, 765],
  [1, 1, 0, 50, 5000],
  [1, 1, 0, 50, 4999],
  [0, 550, 0, 286, 765],
  [9, 1111, 1, 1, 10000],
  [2, 50, 1, 5, 0],
];
function expected(row) {
  const [a, p, b, q, rate] = row.map(BigInt);
  const sum = a * p + b * q,
    tax = (sum * rate + 5000n) / 10000n;
  return [sum, tax, sum + tax]
    .map((x) => `${String(x / 100n)}.${String(x % 100n).padStart(2, '0')}`)
    .join(' ');
}
const task = {
  pageid: 9856,
  revision: 418444,
  inputs,
  expected: inputs.map(expected),
  name: `bill`,
  javascript: `function bill(first, price, second, cost, rate) {
  const amounts = new Array(18).fill(0);
  let a = first;
  let b = second;
  let carry = 0;
  for (let i = 0; i < 6; i++) {
    const subtotal = a % 10000 * price + b % 10000 * cost + carry;
    amounts[i] = subtotal % 10000;
    carry = Math.floor(subtotal / 10000);
    a = Math.floor(a / 10000);
    b = Math.floor(b / 10000);
  }
  carry = 5000;
  for (let j = 0; j < 7; j++) {
    let product = carry;
    if (j < 6) {
      product += amounts[j] * rate;
    }
    if (j > 0) {
      amounts[j + 5] = product % 10000;
    }
    carry = Math.floor(product / 10000);
  }
  carry = 0;
  for (let k = 0; k < 6; k++) {
    const sum = amounts[k] + amounts[6 + k] + carry;
    amounts[12 + k] = sum % 10000;
    carry = Math.floor(sum / 10000);
  }
  let out = "";
  for (let row = 0; row < 3; row++) {
    if (row > 0) {
      out += " ";
    }
    let show = 0;
    let pos = 6;
    while (pos > 0) {
      pos -= 1;
      const value = amounts[row * 6 + pos];
      let scale = 1000;
      while (scale > 0) {
        const digit = Math.floor(value / scale) % 10;
        if (digit > 0 || (pos === 0 && scale === 100)) {
          show = 1;
        }
        if (pos === 0 && scale === 10) {
          out += ".";
        }
        if (show === 1) {
          out = \`\${out}\${digit}\`;
        }
        scale = Math.floor(scale / 10);
      }
    }
  }
  return out;
}`,
  python: `def bill(first, price, second, cost, rate):
    amounts = [0] * (18)
    a = first
    b = second
    carry = 0
    for i in range(0, 6):
        subtotal = a % 10000 * price + b % 10000 * cost + carry
        amounts[i] = subtotal % 10000
        carry = subtotal // 10000
        a = a // 10000
        b = b // 10000
    carry = 5000
    for j in range(0, 7):
        product = carry
        if j < 6:
            product += amounts[j] * rate
        if j > 0:
            amounts[j + 5] = product % 10000
        carry = product // 10000
    carry = 0
    for k in range(0, 6):
        sum = amounts[k] + amounts[6 + k] + carry
        amounts[12 + k] = sum % 10000
        carry = sum // 10000
    out = ""
    for row in range(0, 3):
        if row > 0:
            out += " "
        show = 0
        pos = 6
        while pos > 0:
            pos -= 1
            value = amounts[row * 6 + pos]
            scale = 1000
            while scale > 0:
                digit = value // scale % 10
                if digit > 0 or (pos == 0 and scale == 100):
                    show = 1
                if pos == 0 and scale == 10:
                    out += "."
                if show == 1:
                    out = f"{out}{digit}"
                scale = scale // 10
    return out`,
  go: `func bill(first int, price int, second int, cost int, rate int) string {
  amounts := make([]int, 18)
  a := first
  b := second
  carry := 0
  for i := 0; i < 6; i++ {
    subtotal := a % 10000 * price + b % 10000 * cost + carry
    amounts[i] = subtotal % 10000
    carry = subtotal / 10000
    a = a / 10000
    b = b / 10000
  }
  carry = 5000
  for j := 0; j < 7; j++ {
    product := carry
    if j < 6 {
      product += amounts[j] * rate
    }
    if j > 0 {
      amounts[j + 5] = product % 10000
    }
    carry = product / 10000
  }
  carry = 0
  for k := 0; k < 6; k++ {
    sum := amounts[k] + amounts[6 + k] + carry
    amounts[12 + k] = sum % 10000
    carry = sum / 10000
  }
  out := ""
  for row := 0; row < 3; row++ {
    if row > 0 {
      out += " "
    }
    show := 0
    pos := 6
    for pos > 0 {
      pos -= 1
      value := amounts[row * 6 + pos]
      scale := 1000
      for scale > 0 {
        digit := value / scale % 10
        if digit > 0 || (pos == 0 && scale == 100) {
          show = 1
        }
        if pos == 0 && scale == 10 {
          out += "."
        }
        if show == 1 {
          out = fmt.Sprintf("%v%v", out, digit)
        }
        scale = scale / 10
      }
    }
  }
  return out
}`,
  rust: `fn bill(first: i64, price: i64, second: i64, cost: i64, rate: i64) -> String {
  let mut amounts = vec![0; (18) as usize];
  let mut a = first;
  let mut b = second;
  let mut carry = 0;
  for i in 0..6 {
    let subtotal = a % 10000 * price + b % 10000 * cost + carry;
    amounts[(i) as usize] = subtotal % 10000;
    carry = subtotal / 10000;
    a = a / 10000;
    b = b / 10000;
  }
  carry = 5000;
  for j in 0..7 {
    let mut product = carry;
    if j < 6 {
      product += amounts[(j) as usize] * rate;
    }
    if j > 0 {
      amounts[(j + 5) as usize] = product % 10000;
    }
    carry = product / 10000;
  }
  carry = 0;
  for k in 0..6 {
    let sum = amounts[(k) as usize] + amounts[(6 + k) as usize] + carry;
    amounts[(12 + k) as usize] = sum % 10000;
    carry = sum / 10000;
  }
  let mut out = String::new();
  for row in 0..3 {
    if row > 0 {
      out.push_str(" ");
    }
    let mut show = 0;
    let mut pos = 6;
    while pos > 0 {
      pos -= 1;
      let value = amounts[(row * 6 + pos) as usize];
      let mut scale = 1000;
      while scale > 0 {
        let digit = value / scale % 10;
        if digit > 0 || (pos == 0 && scale == 100) {
          show = 1;
        }
        if pos == 0 && scale == 10 {
          out.push_str(".");
        }
        if show == 1 {
          out = format!("{}{}", out, digit);
        }
        scale = scale / 10;
      }
    }
  }
  return out;
}`,
};
export const exactCents = [task];
