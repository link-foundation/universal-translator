import { withText } from './strings.mjs';
// Trace valid space-separated RPN with unsigned integer literals,
// nonzero divisors and nonnegative integer exponents. Rows use exact
// fractions. For each prefix parse complete trees from right to left
// and reduce only their final values, independently of the stack.
function expected([expression]) {
  const tokens = expression.split(' ');
  return tokens
    .map((token, end) => {
      let i = end;
      function read() {
        const op = tokens[i--];
        if (/^\d+$/.test(op)) {
          return [BigInt(op), 1n];
        }
        const [c, d] = read(),
          [a, b] = read();
        switch (op) {
          case '+':
            return [a * d + c * b, b * d];
          case '-':
            return [a * d - c * b, b * d];
          case '*':
            return [a * c, b * d];
          case '/':
            return [a * d, b * c];
          case '^':
            return [a ** (c / d), b ** (c / d)];
          default:
            throw Error(op);
        }
      }
      const row = [];
      while (i >= 0) {
        const [x, y] = read();
        let a = x,
          b = y;
        while (b) {
          [a, b] = [b, a % b];
        }
        const g = (a < 0n ? -a : a) * (y < 0n ? -1n : 1n);
        row.unshift(y === g ? String(x / g) : `${x / g}/${y / g}`);
      }
      return [token, ...row].join(' ');
    })
    .join('\n');
}
const inputs = [
  ['3 4 2 * 1 5 - 2 3 ^ ^ / +'],
  ['12 3 2 - / 8 +'],
  ['1 2 / 3 ^'],
  ['9 3 5 - /'],
  ['5 0 ^'],
  ['4 4 - 7 /'],
];
const task = withText({
  pageid: 8195,
  revision: 420150,
  inputs,
  expected: inputs.map(expected),
  name: `trace`,
  javascript: `function trace(source) {
  let out = "";
  const size = ut_scalar_length(source);
  const top = new Array(size).fill(0);
  const bottom = new Array(size).fill(0);
  let length = 0;
  let start = 0;
  while (start < size) {
    let stop = start;
    while (stop < size && ut_scalar_compare(ut_scalar_at(source, stop), " ") !== 0) {
      stop += 1;
    }
    const token = ut_scalar_slice(source, start, stop);
    if (start > 0) {
      out += "\\n";
    }
    out += token;
    const first = ut_scalar_at(source, start);
    if (ut_scalar_compare(first, "0") >= 0 && ut_scalar_compare(first, "9") <= 0) {
      let value = 0;
      for (let index = start; index < stop; index++) {
        const ch = ut_scalar_at(source, index);
        let digit = 0;
        while (ut_scalar_compare(ch, ut_scalar_at("0123456789", digit)) !== 0) {
          digit += 1;
        }
        value = value * 10 + digit;
      }
      top[length] = value;
      bottom[length] = 1;
      length += 1;
    } else {
      length -= 1;
      const a = top[length - 1];
      const b = bottom[length - 1];
      const c = top[length];
      const d = bottom[length];
      let x = a * d + c * b;
      let y = b * d;
      if (ut_scalar_compare(token, "-") === 0) {
        x = a * d - c * b;
      }
      if (ut_scalar_compare(token, "*") === 0) {
        x = a * c;
      }
      if (ut_scalar_compare(token, "/") === 0) {
        x = a * d;
        y = b * c;
      }
      if (ut_scalar_compare(token, "^") === 0) {
        x = 1;
        y = 1;
        let power = c;
        while (power > 0) {
          x = x * a;
          y = y * b;
          power -= 1;
        }
      }
      if (y < 0) {
        x = 0 - x;
        y = 0 - y;
      }
      let u = x;
      if (u < 0) {
        u = 0 - u;
      }
      let v = y;
      while (v > 0) {
        const rem = u % v;
        u = v;
        v = rem;
      }
      top[length - 1] = Math.floor(x / u);
      bottom[length - 1] = Math.floor(y / u);
    }
    for (let j = 0; j < length; j++) {
      const num = top[j];
      const den = bottom[j];
      out += " ";
      out = \`\${out}\${num}\`;
      if (den !== 1) {
        out += "/";
        out = \`\${out}\${den}\`;
      }
    }
    start = stop + 1;
  }
  return out;
}`,
  python: `def trace(source):
    out = ""
    size = ut_scalar_length(source)
    top = [0] * (size)
    bottom = [0] * (size)
    length = 0
    start = 0
    while start < size:
        stop = start
        while stop < size and ut_scalar_compare(ut_scalar_at(source, stop), " ") != 0:
            stop += 1
        token = ut_scalar_slice(source, start, stop)
        if start > 0:
            out += "\\n"
        out += token
        first = ut_scalar_at(source, start)
        if ut_scalar_compare(first, "0") >= 0 and ut_scalar_compare(first, "9") <= 0:
            value = 0
            for index in range(start, stop):
                ch = ut_scalar_at(source, index)
                digit = 0
                while ut_scalar_compare(ch, ut_scalar_at("0123456789", digit)) != 0:
                    digit += 1
                value = value * 10 + digit
            top[length] = value
            bottom[length] = 1
            length += 1
        else:
            length -= 1
            a = top[length - 1]
            b = bottom[length - 1]
            c = top[length]
            d = bottom[length]
            x = a * d + c * b
            y = b * d
            if ut_scalar_compare(token, "-") == 0:
                x = a * d - c * b
            if ut_scalar_compare(token, "*") == 0:
                x = a * c
            if ut_scalar_compare(token, "/") == 0:
                x = a * d
                y = b * c
            if ut_scalar_compare(token, "^") == 0:
                x = 1
                y = 1
                power = c
                while power > 0:
                    x = x * a
                    y = y * b
                    power -= 1
            if y < 0:
                x = 0 - x
                y = 0 - y
            u = x
            if u < 0:
                u = 0 - u
            v = y
            while v > 0:
                rem = u % v
                u = v
                v = rem
            top[length - 1] = x // u
            bottom[length - 1] = y // u
        for j in range(0, length):
            num = top[j]
            den = bottom[j]
            out += " "
            out = f"{out}{num}"
            if den != 1:
                out += "/"
                out = f"{out}{den}"
        start = stop + 1
    return out`,
  go: `func trace(source string) string {
  out := ""
  size := ut_scalar_length(source)
  top := make([]int, size)
  bottom := make([]int, size)
  length := 0
  start := 0
  for start < size {
    stop := start
    for stop < size && ut_scalar_compare(ut_scalar_at(source, stop), " ") != 0 {
      stop += 1
    }
    token := ut_scalar_slice(source, start, stop)
    if start > 0 {
      out += "\\n"
    }
    out += token
    first := ut_scalar_at(source, start)
    if ut_scalar_compare(first, "0") >= 0 && ut_scalar_compare(first, "9") <= 0 {
      value := 0
      for index := start; index < stop; index++ {
        ch := ut_scalar_at(source, index)
        digit := 0
        for ut_scalar_compare(ch, ut_scalar_at("0123456789", digit)) != 0 {
          digit += 1
        }
        value = value * 10 + digit
      }
      top[length] = value
      bottom[length] = 1
      length += 1
    } else {
      length -= 1
      a := top[length - 1]
      b := bottom[length - 1]
      c := top[length]
      d := bottom[length]
      x := a * d + c * b
      y := b * d
      if ut_scalar_compare(token, "-") == 0 {
        x = a * d - c * b
      }
      if ut_scalar_compare(token, "*") == 0 {
        x = a * c
      }
      if ut_scalar_compare(token, "/") == 0 {
        x = a * d
        y = b * c
      }
      if ut_scalar_compare(token, "^") == 0 {
        x = 1
        y = 1
        power := c
        for power > 0 {
          x = x * a
          y = y * b
          power -= 1
        }
      }
      if y < 0 {
        x = 0 - x
        y = 0 - y
      }
      u := x
      if u < 0 {
        u = 0 - u
      }
      v := y
      for v > 0 {
        rem := u % v
        u = v
        v = rem
      }
      top[length - 1] = x / u
      bottom[length - 1] = y / u
    }
    for j := 0; j < length; j++ {
      num := top[j]
      den := bottom[j]
      out += " "
      out = fmt.Sprintf("%v%v", out, num)
      if den != 1 {
        out += "/"
        out = fmt.Sprintf("%v%v", out, den)
      }
    }
    start = stop + 1
  }
  return out
}`,
  rust: `fn trace(source: &str) -> String {
  let mut out = String::new();
  let size = ut_scalar_length(source);
  let mut top = vec![0; (size) as usize];
  let mut bottom = vec![0; (size) as usize];
  let mut length = 0;
  let mut start = 0;
  while start < size {
    let mut stop = start;
    while stop < size && ut_scalar_compare(&ut_scalar_at(source, stop), " ") != 0 {
      stop += 1;
    }
    let token = ut_scalar_slice(source, start, stop);
    if start > 0 {
      out.push_str("\\n");
    }
    out.push_str(&token);
    let first = ut_scalar_at(source, start);
    if ut_scalar_compare(&first, "0") >= 0 && ut_scalar_compare(&first, "9") <= 0 {
      let mut value = 0;
      for index in start..stop {
        let ch = ut_scalar_at(source, index);
        let mut digit = 0;
        while ut_scalar_compare(&ch, &ut_scalar_at("0123456789", digit)) != 0 {
          digit += 1;
        }
        value = value * 10 + digit;
      }
      top[(length) as usize] = value;
      bottom[(length) as usize] = 1;
      length += 1;
    } else {
      length -= 1;
      let a = top[(length - 1) as usize];
      let b = bottom[(length - 1) as usize];
      let c = top[(length) as usize];
      let d = bottom[(length) as usize];
      let mut x = a * d + c * b;
      let mut y = b * d;
      if ut_scalar_compare(&token, "-") == 0 {
        x = a * d - c * b;
      }
      if ut_scalar_compare(&token, "*") == 0 {
        x = a * c;
      }
      if ut_scalar_compare(&token, "/") == 0 {
        x = a * d;
        y = b * c;
      }
      if ut_scalar_compare(&token, "^") == 0 {
        x = 1;
        y = 1;
        let mut power = c;
        while power > 0 {
          x = x * a;
          y = y * b;
          power -= 1;
        }
      }
      if y < 0 {
        x = 0 - x;
        y = 0 - y;
      }
      let mut u = x;
      if u < 0 {
        u = 0 - u;
      }
      let mut v = y;
      while v > 0 {
        let rem = u % v;
        u = v;
        v = rem;
      }
      top[(length - 1) as usize] = x / u;
      bottom[(length - 1) as usize] = y / u;
    }
    for j in 0..length {
      let num = top[(j) as usize];
      let den = bottom[(j) as usize];
      out.push_str(" ");
      out = format!("{}{}", out, num);
      if den != 1 {
        out.push_str("/");
        out = format!("{}{}", out, den);
      }
    }
    start = stop + 1;
  }
  return out;
}`,
});
export const rpnTraces = [task];
