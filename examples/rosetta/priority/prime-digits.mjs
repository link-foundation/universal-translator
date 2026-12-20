import { table, withSieve } from './odd-sieve.mjs';
// Work in decimal strings for the oracle. The source programs
// extract digits arithmetically and retain one-based prime ranks.
function expected([limit, mode, lower, upper, first, last]) {
  const { primes, isPrime } = table(limit);
  const sum = (x) => [...String(x)].reduce((a, d) => a + Number(d), 0);
  const entries = [];
  for (const [index, n] of primes.entries()) {
    if (n < lower || n > upper) {
      continue;
    }
    if (mode) {
      if (sum(n) === sum(index + 1)) {
        entries.push([index + 1, n]);
      }
    } else {
      const reverse = Number([...String(n)].reverse().join(''));
      if (reverse !== n && isPrime(reverse)) {
        entries.push([n]);
      }
    }
  }
  if (entries.length < last) {
    throw Error('Insufficient terms');
  }
  return entries
    .slice(first - 1, last || undefined)
    .flat()
    .join(' ');
}
const sources = withSieve({
  name: `decimal`,
  javascript: `function decimal(limit, mode, lower, upper, first, last) {
  let out = "";
  let rank = 1;
  let count = 0;
  let i = 1;
  while (i < half && (last === 0 || count < last)) {
    if (marked[i] === 0) {
      rank += 1;
      const n = 2 * i + 1;
      if (n >= lower && n <= upper) {
        let x = n;
        let reverse = 0;
        let sum = 0;
        while (x > 0) {
          const digit = x % 10;
          sum += digit;
          reverse = 10 * reverse + digit;
          x = Math.floor(x / 10);
        }
        let accepted = 0;
        if (mode === 0) {
          const pos = Math.floor(reverse / 2);
          if (reverse !== n && reverse % 2 === 1 && marked[pos] === 0) {
            accepted = 1;
          }
        } else {
          let t = rank;
          while (t > 0) {
            sum -= t % 10;
            t = Math.floor(t / 10);
          }
          if (sum === 0) {
            accepted = 1;
          }
        }
        if (accepted === 1) {
          count += 1;
          if (count >= first) {
            if (out !== "") {
              out += " ";
            }
            if (mode === 1) {
              out = \`\${out}\${rank}\`;
              out += " ";
            }
            out = \`\${out}\${n}\`;
          }
        }
      }
    }
    i += 1;
  }
  return out;
}`,
  python: `def decimal(limit, mode, lower, upper, first, last):
    out = ""
    rank = 1
    count = 0
    i = 1
    while i < half and (last == 0 or count < last):
        if marked[i] == 0:
            rank += 1
            n = 2 * i + 1
            if n >= lower and n <= upper:
                x = n
                reverse = 0
                sum = 0
                while x > 0:
                    digit = x % 10
                    sum += digit
                    reverse = 10 * reverse + digit
                    x = x // 10
                accepted = 0
                if mode == 0:
                    pos = reverse // 2
                    if reverse != n and reverse % 2 == 1 and marked[pos] == 0:
                        accepted = 1
                else:
                    t = rank
                    while t > 0:
                        sum -= t % 10
                        t = t // 10
                    if sum == 0:
                        accepted = 1
                if accepted == 1:
                    count += 1
                    if count >= first:
                        if out != "":
                            out += " "
                        if mode == 1:
                            out = f"{out}{rank}"
                            out += " "
                        out = f"{out}{n}"
        i += 1
    return out`,
  go: `func decimal(limit int, mode int, lower int, upper int, first int, last int) string {
  out := ""
  rank := 1
  count := 0
  i := 1
  for i < half && (last == 0 || count < last) {
    if marked[i] == 0 {
      rank += 1
      n := 2 * i + 1
      if n >= lower && n <= upper {
        x := n
        reverse := 0
        sum := 0
        for x > 0 {
          digit := x % 10
          sum += digit
          reverse = 10 * reverse + digit
          x = x / 10
        }
        accepted := 0
        if mode == 0 {
          pos := reverse / 2
          if reverse != n && reverse % 2 == 1 && marked[pos] == 0 {
            accepted = 1
          }
        } else {
          t := rank
          for t > 0 {
            sum -= t % 10
            t = t / 10
          }
          if sum == 0 {
            accepted = 1
          }
        }
        if accepted == 1 {
          count += 1
          if count >= first {
            if out != "" {
              out += " "
            }
            if mode == 1 {
              out = fmt.Sprintf("%v%v", out, rank)
              out += " "
            }
            out = fmt.Sprintf("%v%v", out, n)
          }
        }
      }
    }
    i += 1
  }
  return out
}`,
  rust: `fn decimal(limit: i64, mode: i64, lower: i64, upper: i64, first: i64, last: i64) -> String {
  let mut out = String::new();
  let mut rank = 1;
  let mut count = 0;
  let mut i = 1;
  while i < half && (last == 0 || count < last) {
    if marked[(i) as usize] == 0 {
      rank += 1;
      let n = 2 * i + 1;
      if n >= lower && n <= upper {
        let mut x = n;
        let mut reverse = 0;
        let mut sum = 0;
        while x > 0 {
          let digit = x % 10;
          sum += digit;
          reverse = 10 * reverse + digit;
          x = x / 10;
        }
        let mut accepted = 0;
        if mode == 0 {
          let pos = reverse / 2;
          if reverse != n && reverse % 2 == 1 && marked[(pos) as usize] == 0 {
            accepted = 1;
          }
        } else {
          let mut t = rank;
          while t > 0 {
            sum -= t % 10;
            t = t / 10;
          }
          if sum == 0 {
            accepted = 1;
          }
        }
        if accepted == 1 {
          count += 1;
          if count >= first {
            if out != "" {
              out.push_str(" ");
            }
            if mode == 1 {
              out = format!("{}{}", out, rank);
              out.push_str(" ");
            }
            out = format!("{}{}", out, n);
          }
        }
      }
    }
    i += 1;
  }
  return out;
}`,
});
const ranks = [
  [10000, 1, 2, 9999, 1, 1],
  [100000, 1, 2, 99999, 1, 50],
];
const reverse = [
  [1000, 0, 2, 999, 1, 20],
  [10000, 0, 7700, 8000, 1, 0],
  [1000000, 0, 2, 999999, 10000, 10000],
];
const emirp = {
  pageid: 10055,
  revision: 419046,
  ...sources,
  inputs: reverse,
  expected: reverse.map(expected),
};
const honaker = {
  pageid: 18173,
  revision: 417370,
  ...sources,
  inputs: ranks,
  expected: ranks.map(expected),
};
export const primeDigits = [emirp, honaker];
