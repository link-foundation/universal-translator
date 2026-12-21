// If n^2 = a*place + b and n = a + b with positive parts,
// n(n-1) = a(place-1) and a<n, so only place>n can work.
// Check against every string split, including zero-padded suffixes.
function expected([base, limit]) {
  const values = [1];
  for (let n = 2; n < limit; n++) {
    const digits = (n * n).toString(base);
    for (let i = 1; i < digits.length; i++) {
      const a = parseInt(digits.slice(0, i), base),
        b = parseInt(digits.slice(i), base);
      if (b > 0 && a + b === n) {
        values.push(n);
        break;
      }
    }
  }
  return values.join(' ');
}
const inputs = [
  [10, 101],
  [10, 10000],
  [2, 256],
  [17, 10000],
];
const task = {
  pageid: 7255,
  revision: 419505,
  inputs,
  expected: inputs.map(expected),
  name: `splits`,
  javascript: `function splits(base, limit) {
  let out = "";
  let scale = base;
  for (let n = 1; n < limit; n++) {
    if (n === scale) {
      scale = scale * base;
    }
    let place = scale;
    const square = n * n;
    let found = 0;
    while (place <= square && found === 0) {
      if (Math.floor(square / place) + square % place === n) {
        found = 1;
      }
      place = place * base;
    }
    if (n === 1 || found === 1) {
      if (n > 1) {
        out += " ";
      }
      out = \`\${out}\${n}\`;
    }
  }
  return out;
}`,
  python: `def splits(base, limit):
    out = ""
    scale = base
    for n in range(1, limit):
        if n == scale:
            scale = scale * base
        place = scale
        square = n * n
        found = 0
        while place <= square and found == 0:
            if square // place + square % place == n:
                found = 1
            place = place * base
        if n == 1 or found == 1:
            if n > 1:
                out += " "
            out = f"{out}{n}"
    return out`,
  go: `func splits(base int, limit int) string {
  out := ""
  scale := base
  for n := 1; n < limit; n++ {
    if n == scale {
      scale = scale * base
    }
    place := scale
    square := n * n
    found := 0
    for place <= square && found == 0 {
      if square / place + square % place == n {
        found = 1
      }
      place = place * base
    }
    if n == 1 || found == 1 {
      if n > 1 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, n)
    }
  }
  return out
}`,
  rust: `fn splits(base: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut scale = base;
  for n in 1..limit {
    if n == scale {
      scale = scale * base;
    }
    let mut place = scale;
    let square = n * n;
    let mut found = 0;
    while place <= square && found == 0 {
      if square / place + square % place == n {
        found = 1;
      }
      place = place * base;
    }
    if n == 1 || found == 1 {
      if n > 1 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, n);
    }
  }
  return out;
}`,
};
export const squareSplits = [task];
