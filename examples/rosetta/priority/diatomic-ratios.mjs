// The binary branches encode the Calkin–Wilf tree. Each numerator
// is fusc(n) and the denominator is fusc(n + 1).
function pair(i) {
  let a = 0,
    b = 1;
  for (const bit of i.toString(2)) {
    if (bit === '1') {
      a += b;
    } else {
      b += a;
    }
  }
  return [a, b];
}
function rank(p, q) {
  const quotients = [];
  while (q) {
    quotients.push(Math.floor(p / q));
    [p, q] = [q, p % q];
  }
  if (quotients.length % 2 === 0) {
    quotients[quotients.length - 1]--;
    quotients.push(1);
  }
  const bits = quotients
    .reverse()
    .map((n, i) => String(1 - (i % 2)).repeat(n))
    .join('');
  return String(parseInt(bits, 2));
}
const cases = [
  [20, 1, 1],
  [0, 9, 4],
  [0, 83116, 51639],
  [0, 1, 1],
  [0, 1, 5],
];
const calkin = {
  pageid: 13299,
  revision: 419390,
  inputs: cases,
  expected: cases.map(([n, p, q]) =>
    n
      ? Array.from({ length: n }, (_, i) => pair(i + 1).join('/')).join(' ')
      : rank(p, q)
  ),
  name: `calkin`,
  javascript: `function calkin(n, numerator, denominator) {
  let out = "";
  let a = numerator;
  let b = denominator;
  if (n > 0) {
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        out += " ";
      }
      out = \`\${out}\${a}\`;
      out += "/";
      out = \`\${out}\${b}\`;
      const k = Math.floor(a / b);
      const next = (2 * k + 1) * b - a;
      a = b;
      b = next;
    }
  } else {
    let index = 0;
    let place = 1;
    while (a !== b) {
      if (a > b) {
        index += place;
        a -= b;
      } else {
        b -= a;
      }
      place = place * 2;
    }
    index += place;
    out = \`\${out}\${index}\`;
  }
  return out;
}`,
  python: `def calkin(n, numerator, denominator):
    out = ""
    a = numerator
    b = denominator
    if n > 0:
        for i in range(0, n):
            if i > 0:
                out += " "
            out = f"{out}{a}"
            out += "/"
            out = f"{out}{b}"
            k = a // b
            next = (2 * k + 1) * b - a
            a = b
            b = next
    else:
        index = 0
        place = 1
        while a != b:
            if a > b:
                index += place
                a -= b
            else:
                b -= a
            place = place * 2
        index += place
        out = f"{out}{index}"
    return out`,
  go: `func calkin(n int, numerator int, denominator int) string {
  out := ""
  a := numerator
  b := denominator
  if n > 0 {
    for i := 0; i < n; i++ {
      if i > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, a)
      out += "/"
      out = fmt.Sprintf("%v%v", out, b)
      k := a / b
      next := (2 * k + 1) * b - a
      a = b
      b = next
    }
  } else {
    index := 0
    place := 1
    for a != b {
      if a > b {
        index += place
        a -= b
      } else {
        b -= a
      }
      place = place * 2
    }
    index += place
    out = fmt.Sprintf("%v%v", out, index)
  }
  return out
}`,
  rust: `fn calkin(n: i64, numerator: i64, denominator: i64) -> String {
  let mut out = String::new();
  let mut a = numerator;
  let mut b = denominator;
  if n > 0 {
    for i in 0..n {
      if i > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, a);
      out.push_str("/");
      out = format!("{}{}", out, b);
      let k = a / b;
      let next = (2 * k + 1) * b - a;
      a = b;
      b = next;
    }
  } else {
    let mut index = 0;
    let mut place = 1;
    while a != b {
      if a > b {
        index += place;
        a -= b;
      } else {
        b -= a;
      }
      place = place * 2;
    }
    index += place;
    out = format!("{}{}", out, index);
  }
  return out;
}`,
};
function records(limit) {
  const values = [];
  let previous = 0;
  for (let i = 0; i < limit; i++) {
    const [a] = pair(i);
    if (String(a).length > previous) {
      previous++;
      values.push(
        [i, a]
          .map((x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ','))
          .join('=')
      );
    }
  }
  return values.join(' ');
}
const fusc = {
  pageid: 12254,
  revision: 419050,
  inputs: [
    [61, 0],
    [65536, 1],
  ],
  expected: [
    Array.from({ length: 61 }, (_, i) => pair(i)[0]).join(' '),
    records(65536),
  ],
  name: `fusc`,
  javascript: `function fusc(n, records) {
  const values = new Array(n).fill(0);
  let out = "";
  let threshold = 0;
  values[1] = 1;
  for (let i = 0; i < n; i++) {
    if (i > 1) {
      const half = Math.floor(i / 2);
      values[i] = values[half];
      if (i % 2 === 1) {
        values[i] += values[half + 1];
      }
    }
    const value = values[i];
    if (records === 0 || value >= threshold) {
      if (i > 0) {
        out += " ";
      }
      if (records === 1) {
        for (let j = 0; j < 2; j++) {
          let x = i;
          if (j === 1) {
            x = value;
            out += "=";
          }
          if (x >= 1000) {
            const thousands = Math.floor(x / 1000);
            out = \`\${out}\${thousands}\`;
            out += ",";
            x = x % 1000;
            if (x < 100) {
              out += "0";
            }
            if (x < 10) {
              out += "0";
            }
          }
          out = \`\${out}\${x}\`;
        }
        if (threshold === 0) {
          threshold = 10;
        } else {
          threshold = threshold * 10;
        }
      } else {
        out = \`\${out}\${value}\`;
      }
    }
  }
  return out;
}`,
  python: `def fusc(n, records):
    values = [0] * (n)
    out = ""
    threshold = 0
    values[1] = 1
    for i in range(0, n):
        if i > 1:
            half = i // 2
            values[i] = values[half]
            if i % 2 == 1:
                values[i] += values[half + 1]
        value = values[i]
        if records == 0 or value >= threshold:
            if i > 0:
                out += " "
            if records == 1:
                for j in range(0, 2):
                    x = i
                    if j == 1:
                        x = value
                        out += "="
                    if x >= 1000:
                        thousands = x // 1000
                        out = f"{out}{thousands}"
                        out += ","
                        x = x % 1000
                        if x < 100:
                            out += "0"
                        if x < 10:
                            out += "0"
                    out = f"{out}{x}"
                if threshold == 0:
                    threshold = 10
                else:
                    threshold = threshold * 10
            else:
                out = f"{out}{value}"
    return out`,
  go: `func fusc(n int, records int) string {
  values := make([]int, n)
  out := ""
  threshold := 0
  values[1] = 1
  for i := 0; i < n; i++ {
    if i > 1 {
      half := i / 2
      values[i] = values[half]
      if i % 2 == 1 {
        values[i] += values[half + 1]
      }
    }
    value := values[i]
    if records == 0 || value >= threshold {
      if i > 0 {
        out += " "
      }
      if records == 1 {
        for j := 0; j < 2; j++ {
          x := i
          if j == 1 {
            x = value
            out += "="
          }
          if x >= 1000 {
            thousands := x / 1000
            out = fmt.Sprintf("%v%v", out, thousands)
            out += ","
            x = x % 1000
            if x < 100 {
              out += "0"
            }
            if x < 10 {
              out += "0"
            }
          }
          out = fmt.Sprintf("%v%v", out, x)
        }
        if threshold == 0 {
          threshold = 10
        } else {
          threshold = threshold * 10
        }
      } else {
        out = fmt.Sprintf("%v%v", out, value)
      }
    }
  }
  return out
}`,
  rust: `fn fusc(n: i64, records: i64) -> String {
  let mut values = vec![0; (n) as usize];
  let mut out = String::new();
  let mut threshold = 0;
  values[(1) as usize] = 1;
  for i in 0..n {
    if i > 1 {
      let half = i / 2;
      values[(i) as usize] = values[(half) as usize];
      if i % 2 == 1 {
        values[(i) as usize] += values[(half + 1) as usize];
      }
    }
    let value = values[(i) as usize];
    if records == 0 || value >= threshold {
      if i > 0 {
        out.push_str(" ");
      }
      if records == 1 {
        for j in 0..2 {
          let mut x = i;
          if j == 1 {
            x = value;
            out.push_str("=");
          }
          if x >= 1000 {
            let thousands = x / 1000;
            out = format!("{}{}", out, thousands);
            out.push_str(",");
            x = x % 1000;
            if x < 100 {
              out.push_str("0");
            }
            if x < 10 {
              out.push_str("0");
            }
          }
          out = format!("{}{}", out, x);
        }
        if threshold == 0 {
          threshold = 10;
        } else {
          threshold = threshold * 10;
        }
      } else {
        out = format!("{}{}", out, value);
      }
    }
  }
  return out;
}`,
};
export const diatomicRatios = [calkin, fusc];
