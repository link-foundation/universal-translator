// Compare adjacent-fraction traversal against sorting explicit
// reduced fractions and summing totients for the longer sequences.
function gcd(x, y) {
  return y ? gcd(y, x % y) : x;
}
function expected([order, list]) {
  if (list) {
    const fractions = [];
    for (let d = 1; d <= order; d++) {
      for (let n = 0; n <= d; n++) {
        if (gcd(n, d) === 1) {
          fractions.push([n, d]);
        }
      }
    }
    return fractions
      .sort(([a, b], [c, d]) => a * d - b * c)
      .map((pair) => pair.join('/'))
      .join(' ');
  }
  const phi = Array.from({ length: order + 1 }, (_, i) => i);
  for (let p = 2; p <= order; p++) {
    if (phi[p] === p) {
      for (let k = p; k <= order; k += p) {
        phi[k] -= phi[k] / p;
      }
    }
  }
  return String(phi.reduce((a, b) => a + b, 1));
}
const inputs = [
  ...Array.from({ length: 11 }, (_, i) => [i + 1, 1]),
  ...Array.from({ length: 10 }, (_, i) => [100 * (i + 1), 0]),
];
const farey = {
  pageid: 10070,
  revision: 419047,
  inputs,
  expected: inputs.map(expected),
  name: `farey`,
  javascript: `function farey(order, list) {
  let out = "";
  let a = 0;
  let b = 1;
  let c = 1;
  let d = order;
  let count = 1;
  if (list === 1) {
    out += "0/1";
  }
  while (c <= order) {
    if (list === 1) {
      out += " ";
      out = \`\${out}\${c}\`;
      out += "/";
      out = \`\${out}\${d}\`;
    }
    count += 1;
    const k = Math.floor((order + b) / d);
    const nextC = k * c - a;
    const nextD = k * d - b;
    a = c;
    b = d;
    c = nextC;
    d = nextD;
  }
  if (list === 0) {
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def farey(order, list):
    out = ""
    a = 0
    b = 1
    c = 1
    d = order
    count = 1
    if list == 1:
        out += "0/1"
    while c <= order:
        if list == 1:
            out += " "
            out = f"{out}{c}"
            out += "/"
            out = f"{out}{d}"
        count += 1
        k = (order + b) // d
        nextC = k * c - a
        nextD = k * d - b
        a = c
        b = d
        c = nextC
        d = nextD
    if list == 0:
        out = f"{out}{count}"
    return out`,
  go: `func farey(order int, list int) string {
  out := ""
  a := 0
  b := 1
  c := 1
  d := order
  count := 1
  if list == 1 {
    out += "0/1"
  }
  for c <= order {
    if list == 1 {
      out += " "
      out = fmt.Sprintf("%v%v", out, c)
      out += "/"
      out = fmt.Sprintf("%v%v", out, d)
    }
    count += 1
    k := (order + b) / d
    nextC := k * c - a
    nextD := k * d - b
    a = c
    b = d
    c = nextC
    d = nextD
  }
  if list == 0 {
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn farey(order: i64, list: i64) -> String {
  let mut out = String::new();
  let mut a = 0;
  let mut b = 1;
  let mut c = 1;
  let mut d = order;
  let mut count = 1;
  if list == 1 {
    out.push_str("0/1");
  }
  while c <= order {
    if list == 1 {
      out.push_str(" ");
      out = format!("{}{}", out, c);
      out.push_str("/");
      out = format!("{}{}", out, d);
    }
    count += 1;
    let k = (order + b) / d;
    let nextC = k * c - a;
    let nextD = k * d - b;
    a = c;
    b = d;
    c = nextC;
    d = nextD;
  }
  if list == 0 {
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
export const orderedFractions = [farey];
