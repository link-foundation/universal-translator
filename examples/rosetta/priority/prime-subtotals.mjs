import { table, withSieve } from './odd-sieve.mjs';
// The programs use arithmetic splits. Check against decimal
// substrings, including leading zeroes on the right of a split.
function split([limit, first, last]) {
  const { isPrime } = table(limit);
  const terms = [];
  for (let n = 0; n < limit && terms.length < last; n++) {
    const text = String(n);
    if (
      [...text]
        .slice(1)
        .every((_, i) =>
          isPrime(Number(text.slice(0, i + 1)) + Number(text.slice(i + 1)))
        )
    ) {
      terms.push(n);
    }
  }
  if (terms.length < last) {
    throw Error('Insufficient terms');
  }
  return terms.slice(first - 1).join(' ');
}
const slices = [
  [1000, 1, 45],
  [32768, 241, 250],
];
const magnanimous = {
  pageid: 12802,
  revision: 420305,
  inputs: slices,
  expected: slices.map(split),
  ...withSieve({
    name: `splits`,
    javascript: `function splits(limit, first, last) {
  let out = "";
  let count = 0;
  let n = 0;
  while (n < limit && count < last) {
    let place = 10;
    let good = 1;
    while (place <= n && good === 1) {
      const sum = Math.floor(n / place) + n % place;
      const pos = Math.floor(sum / 2);
      if (sum !== 2 && (sum % 2 === 0 || marked[pos] === 1)) {
        good = 0;
      }
      place = place * 10;
    }
    if (good === 1) {
      count += 1;
      if (count >= first) {
        if (count > first) {
          out += " ";
        }
        out = \`\${out}\${n}\`;
      }
    }
    n += 1;
  }
  return out;
}`,
    python: `def splits(limit, first, last):
    out = ""
    count = 0
    n = 0
    while n < limit and count < last:
        place = 10
        good = 1
        while place <= n and good == 1:
            sum = n // place + n % place
            pos = sum // 2
            if sum != 2 and (sum % 2 == 0 or marked[pos] == 1):
                good = 0
            place = place * 10
        if good == 1:
            count += 1
            if count >= first:
                if count > first:
                    out += " "
                out = f"{out}{n}"
        n += 1
    return out`,
    go: `func splits(limit int, first int, last int) string {
  out := ""
  count := 0
  n := 0
  for n < limit && count < last {
    place := 10
    good := 1
    for place <= n && good == 1 {
      sum := n / place + n % place
      pos := sum / 2
      if sum != 2 && (sum % 2 == 0 || marked[pos] == 1) {
        good = 0
      }
      place = place * 10
    }
    if good == 1 {
      count += 1
      if count >= first {
        if count > first {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
      }
    }
    n += 1
  }
  return out
}`,
    rust: `fn splits(limit: i64, first: i64, last: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 0;
  while n < limit && count < last {
    let mut place = 10;
    let mut good = 1;
    while place <= n && good == 1 {
      let sum = n / place + n % place;
      let pos = sum / 2;
      if sum != 2 && (sum % 2 == 0 || marked[(pos) as usize] == 1) {
        good = 0;
      }
      place = place * 10;
    }
    if good == 1 {
      count += 1;
      if count >= first {
        if count > first {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
      }
    }
    n += 1;
  }
  return out;
}`,
  }),
};
// Require at least one group of three nontrivial divisors.
// Use divisor pairs to check the programs' ordered scans.
function triples([limit, end]) {
  const { isPrime } = table(limit);
  const hits = [];
  for (let n = 4; n < end; n++) {
    const list = [];
    for (let d = 2; d * d <= n; d++) {
      if (n % d) {
        continue;
      }
      list.push(d);
      if (d * d !== n) {
        list.push(n / d);
      }
    }
    if (!list.length || list.length % 3) {
      continue;
    }
    list.sort((a, b) => a - b);
    if (list.every((x, i) => i % 3 || isPrime(x + list[i + 1] + list[i + 2]))) {
      hits.push(n);
    }
  }
  return hits.join(' ');
}
const bounds = [
  [512, 166],
  [2048, 1000],
];
const calmo = {
  pageid: 18492,
  revision: 420686,
  inputs: bounds,
  expected: bounds.map(triples),
  ...withSieve({
    name: `triples`,
    javascript: `function triples(limit, end) {
  let out = "";
  for (let n = 4; n < end; n++) {
    let count = 0;
    let total = 0;
    let d = 2;
    let valid = 1;
    while (d * 2 <= n && valid === 1) {
      if (n % d === 0) {
        total += d;
        count += 1;
        if (count % 3 === 0) {
          const pos = Math.floor(total / 2);
          if (total % 2 === 0 || marked[pos] === 1) {
            valid = 0;
          }
          total = 0;
        }
      }
      d += 1;
    }
    if (count > 0 && count % 3 === 0 && valid === 1) {
      if (out !== "") {
        out += " ";
      }
      out = \`\${out}\${n}\`;
    }
  }
  return out;
}`,
    python: `def triples(limit, end):
    out = ""
    for n in range(4, end):
        count = 0
        total = 0
        d = 2
        valid = 1
        while d * 2 <= n and valid == 1:
            if n % d == 0:
                total += d
                count += 1
                if count % 3 == 0:
                    pos = total // 2
                    if total % 2 == 0 or marked[pos] == 1:
                        valid = 0
                    total = 0
            d += 1
        if count > 0 and count % 3 == 0 and valid == 1:
            if out != "":
                out += " "
            out = f"{out}{n}"
    return out`,
    go: `func triples(limit int, end int) string {
  out := ""
  for n := 4; n < end; n++ {
    count := 0
    total := 0
    d := 2
    valid := 1
    for d * 2 <= n && valid == 1 {
      if n % d == 0 {
        total += d
        count += 1
        if count % 3 == 0 {
          pos := total / 2
          if total % 2 == 0 || marked[pos] == 1 {
            valid = 0
          }
          total = 0
        }
      }
      d += 1
    }
    if count > 0 && count % 3 == 0 && valid == 1 {
      if out != "" {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, n)
    }
  }
  return out
}`,
    rust: `fn triples(limit: i64, end: i64) -> String {
  let mut out = String::new();
  for n in 4..end {
    let mut count = 0;
    let mut total = 0;
    let mut d = 2;
    let mut valid = 1;
    while d * 2 <= n && valid == 1 {
      if n % d == 0 {
        total += d;
        count += 1;
        if count % 3 == 0 {
          let pos = total / 2;
          if total % 2 == 0 || marked[(pos) as usize] == 1 {
            valid = 0;
          }
          total = 0;
        }
      }
      d += 1;
    }
    if count > 0 && count % 3 == 0 && valid == 1 {
      if out != "" {
        out.push_str(" ");
      }
      out = format!("{}{}", out, n);
    }
  }
  return out;
}`,
  }),
};
export const primeSubtotals = [magnanimous, calmo];
