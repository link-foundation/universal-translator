// The common fixed-width domain covers the first 19 classes. Check
// arithmetic rotations against a sieve and lexicographic comparison
// of the strings. All rotations of a multi-digit prime must be odd.
function leaders() {
  const composite = new Uint8Array(1000000);
  for (let p = 2; p * p < composite.length; p++) {
    if (!composite[p]) {
      for (let i = p * p; i < composite.length; i += p) {
        composite[i] = 1;
      }
    }
  }
  const result = [];
  for (let n = 2; n < composite.length; n++) {
    if (composite[n]) {
      continue;
    }
    const s = String(n);
    if (
      [...s].every((_, i) => {
        const other = s.slice(i) + s.slice(0, i);
        return other >= s && !composite[Number(other)];
      })
    ) {
      result.push(n);
    }
  }
  return result;
}
const values = leaders();
if (values.length !== 19) {
  throw Error('Incorrect rotation count');
}
const inputs = [[1], [5], [12], [19]];
const task = {
  pageid: 12819,
  revision: 419148,
  inputs,
  expected: inputs.map(([rank]) => values.slice(0, rank).join(' ')),
  name: `circular`,
  javascript: `function circular(rank) {
  let out = "";
  let count = 0;
  let n = 2;
  let place = 1;
  while (count < rank) {
    if (n === place * 10) {
      place = place * 10;
    }
    let valid = 1;
    if (n > 9) {
      let rest = n;
      while (rest > 0 && valid === 1) {
        if (rest % 2 === 0 || rest % 10 === 5) {
          valid = 0;
        }
        rest = Math.floor(rest / 10);
      }
    }
    let value = n;
    let step = place;
    while (step > 0 && valid === 1) {
      let d = 2;
      while (d * d <= value && value % d !== 0) {
        d += 1;
      }
      if (value < n || d * d <= value) {
        valid = 0;
      }
      value = value % 10 * place + Math.floor(value / 10);
      step = Math.floor(step / 10);
    }
    if (valid === 1) {
      if (count > 0) {
        out += " ";
      }
      out = \`\${out}\${n}\`;
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
  python: `def circular(rank):
    out = ""
    count = 0
    n = 2
    place = 1
    while count < rank:
        if n == place * 10:
            place = place * 10
        valid = 1
        if n > 9:
            rest = n
            while rest > 0 and valid == 1:
                if rest % 2 == 0 or rest % 10 == 5:
                    valid = 0
                rest = rest // 10
        value = n
        step = place
        while step > 0 and valid == 1:
            d = 2
            while d * d <= value and value % d != 0:
                d += 1
            if value < n or d * d <= value:
                valid = 0
            value = value % 10 * place + value // 10
            step = step // 10
        if valid == 1:
            if count > 0:
                out += " "
            out = f"{out}{n}"
            count += 1
        n += 1
    return out`,
  go: `func circular(rank int) string {
  out := ""
  count := 0
  n := 2
  place := 1
  for count < rank {
    if n == place * 10 {
      place = place * 10
    }
    valid := 1
    if n > 9 {
      rest := n
      for rest > 0 && valid == 1 {
        if rest % 2 == 0 || rest % 10 == 5 {
          valid = 0
        }
        rest = rest / 10
      }
    }
    value := n
    step := place
    for step > 0 && valid == 1 {
      d := 2
      for d * d <= value && value % d != 0 {
        d += 1
      }
      if value < n || d * d <= value {
        valid = 0
      }
      value = value % 10 * place + value / 10
      step = step / 10
    }
    if valid == 1 {
      if count > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, n)
      count += 1
    }
    n += 1
  }
  return out
}`,
  rust: `fn circular(rank: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 2;
  let mut place = 1;
  while count < rank {
    if n == place * 10 {
      place = place * 10;
    }
    let mut valid = 1;
    if n > 9 {
      let mut rest = n;
      while rest > 0 && valid == 1 {
        if rest % 2 == 0 || rest % 10 == 5 {
          valid = 0;
        }
        rest = rest / 10;
      }
    }
    let mut value = n;
    let mut step = place;
    while step > 0 && valid == 1 {
      let mut d = 2;
      while d * d <= value && value % d != 0 {
        d += 1;
      }
      if value < n || d * d <= value {
        valid = 0;
      }
      value = value % 10 * place + value / 10;
      step = step / 10;
    }
    if valid == 1 {
      if count > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, n);
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
};
export const rotationLeaders = [task];
