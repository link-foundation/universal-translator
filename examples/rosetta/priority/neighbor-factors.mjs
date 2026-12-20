// The references compare factor sets. A generator's state consists
// of the previous term and every excluded value for EKG.
function intersects(a, b) {
  for (let f = 2; f <= Math.min(a, b); f++) {
    if (a % f === 0 && b % f === 0) {
      return true;
    }
  }
  return false;
}
function build(start, n, skip) {
  const a = skip ? [1, 2, 3] : [1, start];
  while (a.length < n) {
    let x = 2;
    while (
      a.includes(x) ||
      !intersects(x, a.at(skip ? -2 : -1)) ||
      (skip && intersects(x, a.at(-1)))
    ) {
      x++;
    }
    a.push(x);
  }
  return a;
}
function convergence(a, b) {
  for (let i = 1; i < a.length; i++) {
    if (
      a[i] === b[i] &&
      a.slice(0, i).every((x) => b.indexOf(x) < i && b.includes(x))
    ) {
      return String(i + 1);
    }
  }
  throw Error('Insufficient terms');
}
const sources = {
  name: `neighbors`,
  javascript: `function neighbors(start, n, skip, other) {
  const used = new Array(1024).fill(0);
  const previous = new Array(2).fill(0);
  const older = new Array(2).fill(0);
  let out = "";
  let difference = 0;
  let length = 2 + skip;
  previous[0] = start;
  previous[1] = other;
  used[start] = 1;
  if (other > 0) {
    used[other] = 2;
    difference = 2;
  } else {
    out += "1 ";
    out = \`\${out}\${start}\`;
  }
  if (skip === 1) {
    older[0] = start;
    previous[0] = 3;
    used[3] = 1;
    out += " 3";
  }
  while (length < n) {
    let side = 0;
    while (side === 0 || (side === 1 && other > 0)) {
      const flag = side + 1;
      let x = 2;
      let found = 0;
      while (found === 0 && x < 1024) {
        if (used[x] === 0 || used[x] === 3 - flag) {
          let a = previous[side];
          let b = x;
          while (b > 0) {
            const rem = a % b;
            a = b;
            b = rem;
          }
          if (skip === 0 && a > 1) {
            found = 1;
          }
          if (skip === 1 && a === 1) {
            let c = older[side];
            let d = x;
            while (d > 0) {
              const residue = c % d;
              c = d;
              d = residue;
            }
            if (c > 1) {
              found = 1;
            }
          }
        }
        if (found === 0) {
          x += 1;
        }
      }
      if (found === 0) {
        return "limit";
      }
      if (used[x] === 0) {
        difference += 1;
      } else {
        difference -= 1;
      }
      used[x] += flag;
      older[side] = previous[side];
      previous[side] = x;
      if (other === 0) {
        out += " ";
        out = \`\${out}\${x}\`;
      }
      side += 1;
    }
    length += 1;
    if (other > 0 && difference === 0 && previous[0] === previous[1]) {
      out = \`\${out}\${length}\`;
      return out;
    }
  }
  return out;
}`,
  python: `def neighbors(start, n, skip, other):
    used = [0] * (1024)
    previous = [0] * (2)
    older = [0] * (2)
    out = ""
    difference = 0
    length = 2 + skip
    previous[0] = start
    previous[1] = other
    used[start] = 1
    if other > 0:
        used[other] = 2
        difference = 2
    else:
        out += "1 "
        out = f"{out}{start}"
    if skip == 1:
        older[0] = start
        previous[0] = 3
        used[3] = 1
        out += " 3"
    while length < n:
        side = 0
        while side == 0 or (side == 1 and other > 0):
            flag = side + 1
            x = 2
            found = 0
            while found == 0 and x < 1024:
                if used[x] == 0 or used[x] == 3 - flag:
                    a = previous[side]
                    b = x
                    while b > 0:
                        rem = a % b
                        a = b
                        b = rem
                    if skip == 0 and a > 1:
                        found = 1
                    if skip == 1 and a == 1:
                        c = older[side]
                        d = x
                        while d > 0:
                            residue = c % d
                            c = d
                            d = residue
                        if c > 1:
                            found = 1
                if found == 0:
                    x += 1
            if found == 0:
                return "limit"
            if used[x] == 0:
                difference += 1
            else:
                difference -= 1
            used[x] += flag
            older[side] = previous[side]
            previous[side] = x
            if other == 0:
                out += " "
                out = f"{out}{x}"
            side += 1
        length += 1
        if other > 0 and difference == 0 and previous[0] == previous[1]:
            out = f"{out}{length}"
            return out
    return out`,
  go: `func neighbors(start int, n int, skip int, other int) string {
  used := make([]int, 1024)
  previous := make([]int, 2)
  older := make([]int, 2)
  out := ""
  difference := 0
  length := 2 + skip
  previous[0] = start
  previous[1] = other
  used[start] = 1
  if other > 0 {
    used[other] = 2
    difference = 2
  } else {
    out += "1 "
    out = fmt.Sprintf("%v%v", out, start)
  }
  if skip == 1 {
    older[0] = start
    previous[0] = 3
    used[3] = 1
    out += " 3"
  }
  for length < n {
    side := 0
    for side == 0 || (side == 1 && other > 0) {
      flag := side + 1
      x := 2
      found := 0
      for found == 0 && x < 1024 {
        if used[x] == 0 || used[x] == 3 - flag {
          a := previous[side]
          b := x
          for b > 0 {
            rem := a % b
            a = b
            b = rem
          }
          if skip == 0 && a > 1 {
            found = 1
          }
          if skip == 1 && a == 1 {
            c := older[side]
            d := x
            for d > 0 {
              residue := c % d
              c = d
              d = residue
            }
            if c > 1 {
              found = 1
            }
          }
        }
        if found == 0 {
          x += 1
        }
      }
      if found == 0 {
        return "limit"
      }
      if used[x] == 0 {
        difference += 1
      } else {
        difference -= 1
      }
      used[x] += flag
      older[side] = previous[side]
      previous[side] = x
      if other == 0 {
        out += " "
        out = fmt.Sprintf("%v%v", out, x)
      }
      side += 1
    }
    length += 1
    if other > 0 && difference == 0 && previous[0] == previous[1] {
      out = fmt.Sprintf("%v%v", out, length)
      return out
    }
  }
  return out
}`,
  rust: `fn neighbors(start: i64, n: i64, skip: i64, other: i64) -> String {
  let mut used = vec![0; (1024) as usize];
  let mut previous = vec![0; (2) as usize];
  let mut older = vec![0; (2) as usize];
  let mut out = String::new();
  let mut difference = 0;
  let mut length = 2 + skip;
  previous[(0) as usize] = start;
  previous[(1) as usize] = other;
  used[(start) as usize] = 1;
  if other > 0 {
    used[(other) as usize] = 2;
    difference = 2;
  } else {
    out.push_str("1 ");
    out = format!("{}{}", out, start);
  }
  if skip == 1 {
    older[(0) as usize] = start;
    previous[(0) as usize] = 3;
    used[(3) as usize] = 1;
    out.push_str(" 3");
  }
  while length < n {
    let mut side = 0;
    while side == 0 || (side == 1 && other > 0) {
      let flag = side + 1;
      let mut x = 2;
      let mut found = 0;
      while found == 0 && x < 1024 {
        if used[(x) as usize] == 0 || used[(x) as usize] == 3 - flag {
          let mut a = previous[(side) as usize];
          let mut b = x;
          while b > 0 {
            let rem = a % b;
            a = b;
            b = rem;
          }
          if skip == 0 && a > 1 {
            found = 1;
          }
          if skip == 1 && a == 1 {
            let mut c = older[(side) as usize];
            let mut d = x;
            while d > 0 {
              let residue = c % d;
              c = d;
              d = residue;
            }
            if c > 1 {
              found = 1;
            }
          }
        }
        if found == 0 {
          x += 1;
        }
      }
      if found == 0 {
        return String::from("limit");
      }
      if used[(x) as usize] == 0 {
        difference += 1;
      } else {
        difference -= 1;
      }
      used[(x) as usize] += flag;
      older[(side) as usize] = previous[(side) as usize];
      previous[(side) as usize] = x;
      if other == 0 {
        out.push_str(" ");
        out = format!("{}{}", out, x);
      }
      side += 1;
    }
    length += 1;
    if other > 0 && difference == 0 && previous[(0) as usize] == previous[(1) as usize] {
      out = format!("{}{}", out, length);
      return out;
    }
  }
  return out;
}`,
};
const yellowstone = {
  pageid: 12735,
  revision: 419888,
  ...sources,
  inputs: [
    [2, 30, 1, 0],
    [2, 100, 1, 0],
  ],
  expected: [30, 100].map((n) => build(2, n, true).join(' ')),
};
const starts = [2, 5, 7, 9, 10];
const ekg = {
  pageid: 12040,
  revision: 417262,
  ...sources,
  inputs: [...starts.map((s) => [s, 10, 0, 0]), [5, 100, 0, 7]],
  expected: [
    ...starts.map((s) => build(s, 10, false).join(' ')),
    convergence(build(5, 100, false), build(7, 100, false)),
  ],
};

export const neighborFactors = [yellowstone, ekg];
