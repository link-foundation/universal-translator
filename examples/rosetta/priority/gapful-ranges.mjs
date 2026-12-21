// Mirror prefixes as decimal text to check the numeric construction.
function palindromes([digit, first, last]) {
  const values = [];
  for (let width = 3; values.length < last; width++) {
    const scale = 10 ** (Math.ceil(width / 2) - 1);
    for (
      let x = digit * scale;
      x < (digit + 1) * scale && values.length < last;
      x++
    ) {
      const text =
        String(x) +
        [...String(x)]
          .reverse()
          .slice(width % 2)
          .join('');
      if (Number(text) % (11 * digit) === 0) {
        values.push(text);
      }
    }
  }
  return values.slice(first - 1).join(' ');
}
const slices = Array.from({ length: 9 }, (_, i) => [
  [i + 1, 1, 20],
  [i + 1, 86, 100],
  [i + 1, 991, 1000],
]).flat();
const pal = {
  pageid: 12635,
  revision: 417513,
  inputs: slices,
  expected: slices.map(palindromes),
  name: `palindromes`,
  javascript: `function palindromes(digit, first, last) {
  let out = "";
  let scale = 10;
  let rank = 0;
  while (rank < last) {
    for (let parity = 0; parity < 2; parity++) {
      let x = digit * scale;
      while (x < (digit + 1) * scale && rank < last) {
        let residue = x % (11 * digit);
        let tail = x;
        if (parity === 0) {
          tail = Math.floor(x / 10);
        }
        let t = tail;
        while (t > 0) {
          residue = (residue * 10 + t % 10) % (11 * digit);
          t = Math.floor(t / 10);
        }
        if (residue === 0) {
          rank += 1;
          if (rank >= first) {
            if (rank > first) {
              out += " ";
            }
            out = \`\${out}\${x}\`;
            while (tail > 0) {
              const d = tail % 10;
              out = \`\${out}\${d}\`;
              tail = Math.floor(tail / 10);
            }
          }
        }
        x += 1;
      }
    }
    scale = scale * 10;
  }
  return out;
}`,
  python: `def palindromes(digit, first, last):
    out = ""
    scale = 10
    rank = 0
    while rank < last:
        for parity in range(0, 2):
            x = digit * scale
            while x < (digit + 1) * scale and rank < last:
                residue = x % (11 * digit)
                tail = x
                if parity == 0:
                    tail = x // 10
                t = tail
                while t > 0:
                    residue = (residue * 10 + t % 10) % (11 * digit)
                    t = t // 10
                if residue == 0:
                    rank += 1
                    if rank >= first:
                        if rank > first:
                            out += " "
                        out = f"{out}{x}"
                        while tail > 0:
                            d = tail % 10
                            out = f"{out}{d}"
                            tail = tail // 10
                x += 1
        scale = scale * 10
    return out`,
  go: `func palindromes(digit int, first int, last int) string {
  out := ""
  scale := 10
  rank := 0
  for rank < last {
    for parity := 0; parity < 2; parity++ {
      x := digit * scale
      for x < (digit + 1) * scale && rank < last {
        residue := x % (11 * digit)
        tail := x
        if parity == 0 {
          tail = x / 10
        }
        t := tail
        for t > 0 {
          residue = (residue * 10 + t % 10) % (11 * digit)
          t = t / 10
        }
        if residue == 0 {
          rank += 1
          if rank >= first {
            if rank > first {
              out += " "
            }
            out = fmt.Sprintf("%v%v", out, x)
            for tail > 0 {
              d := tail % 10
              out = fmt.Sprintf("%v%v", out, d)
              tail = tail / 10
            }
          }
        }
        x += 1
      }
    }
    scale = scale * 10
  }
  return out
}`,
  rust: `fn palindromes(digit: i64, first: i64, last: i64) -> String {
  let mut out = String::new();
  let mut scale = 10;
  let mut rank = 0;
  while rank < last {
    for parity in 0..2 {
      let mut x = digit * scale;
      while x < (digit + 1) * scale && rank < last {
        let mut residue = x % (11 * digit);
        let mut tail = x;
        if parity == 0 {
          tail = x / 10;
        }
        let mut t = tail;
        while t > 0 {
          residue = (residue * 10 + t % 10) % (11 * digit);
          t = t / 10;
        }
        if residue == 0 {
          rank += 1;
          if rank >= first {
            if rank > first {
              out.push_str(" ");
            }
            out = format!("{}{}", out, x);
            while tail > 0 {
              let d = tail % 10;
              out = format!("{}{}", out, d);
              tail = tail / 10;
            }
          }
        }
        x += 1;
      }
    }
    scale = scale * 10;
  }
  return out;
}`,
};
const sets = [
  [100, 30],
  [1000000, 15],
  [1000000000, 10],
  [187, 1],
];
const gapful = {
  pageid: 12630,
  revision: 419053,
  inputs: sets,
  expected: sets.map(([start, n]) => {
    const values = [];
    for (let i = start; values.length < n; i++) {
      const text = String(i);
      if (i % Number(text[0] + text.at(-1)) === 0) {
        values.push(i);
      }
    }
    return `Gapful from ${start}: ${values.join(' ')}`;
  }),
  name: `gapful`,
  javascript: `function gapful(start, n) {
  let out = "Gapful from ";
  out = \`\${out}\${start}\`;
  out += ":";
  let rank = 0;
  let x = start;
  while (rank < n) {
    let d = x;
    while (d >= 10) {
      d = Math.floor(d / 10);
    }
    if (x % (10 * d + x % 10) === 0) {
      out += " ";
      out = \`\${out}\${x}\`;
      rank += 1;
    }
    x += 1;
  }
  return out;
}`,
  python: `def gapful(start, n):
    out = "Gapful from "
    out = f"{out}{start}"
    out += ":"
    rank = 0
    x = start
    while rank < n:
        d = x
        while d >= 10:
            d = d // 10
        if x % (10 * d + x % 10) == 0:
            out += " "
            out = f"{out}{x}"
            rank += 1
        x += 1
    return out`,
  go: `func gapful(start int, n int) string {
  out := "Gapful from "
  out = fmt.Sprintf("%v%v", out, start)
  out += ":"
  rank := 0
  x := start
  for rank < n {
    d := x
    for d >= 10 {
      d = d / 10
    }
    if x % (10 * d + x % 10) == 0 {
      out += " "
      out = fmt.Sprintf("%v%v", out, x)
      rank += 1
    }
    x += 1
  }
  return out
}`,
  rust: `fn gapful(start: i64, n: i64) -> String {
  let mut out = String::from("Gapful from ");
  out = format!("{}{}", out, start);
  out.push_str(":");
  let mut rank = 0;
  let mut x = start;
  while rank < n {
    let mut d = x;
    while d >= 10 {
      d = d / 10;
    }
    if x % (10 * d + x % 10) == 0 {
      out.push_str(" ");
      out = format!("{}{}", out, x);
      rank += 1;
    }
    x += 1;
  }
  return out;
}`,
};
export const gapfulRanges = [gapful, pal];
