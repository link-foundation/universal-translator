import { table, withSieve } from './odd-sieve.mjs';
// Both tasks exclude sums of a prime and a term in another sequence.
// The stated Erdős rank of 999721 includes 2. Interpret the condition
// as "no prime remainder", since 2 - 1! is neither prime nor composite.
// Mark all sums directly to check the programs' difference tests.
function checked([limit, mode, first, last]) {
  const { primes, isPrime } = table(limit);
  const blocked = new Uint8Array(limit);
  for (let x = 1, i = 2; x < limit; x *= mode ? i++ : 2) {
    for (const p of primes) {
      if (p + x >= limit) {
        break;
      }
      blocked[p + x] = 1;
    }
  }
  const matches = [];
  for (let n = 1; n < limit; n++) {
    if ((mode ? isPrime(n) : n % 2) && !blocked[n]) {
      matches.push(n);
    }
  }
  if (last > matches.length) {
    throw Error('Insufficient terms');
  }
  return [...matches.slice(first - 1, last || undefined), matches.length].join(
    ' '
  );
}
const sources = withSieve({
  name: `exclude`,
  javascript: `function exclude(limit, mode, first, last) {
  let out = "";
  let count = 0;
  let n = 1;
  if (mode === 1) {
    n = 2;
  }
  while (n < limit) {
    const slot = Math.floor(n / 2);
    if (mode === 0 || n === 2 || marked[slot] === 0) {
      let offset = 1;
      let multiplier = 2;
      let ok = 1;
      while (offset < n && ok === 1) {
        const diff = n - offset;
        const pos = Math.floor(diff / 2);
        if (diff === 2 || (diff % 2 === 1 && marked[pos] === 0)) {
          ok = 0;
        }
        offset = offset * multiplier;
        if (mode === 1) {
          multiplier += 1;
        }
      }
      if (ok === 1) {
        count += 1;
        if (count >= first && (last === 0 || count <= last)) {
          if (out !== "") {
            out += " ";
          }
          out = \`\${out}\${n}\`;
        }
      }
    }
    if (n === 2) {
      n = 3;
    } else {
      n += 2;
    }
  }
  out += " ";
  out = \`\${out}\${count}\`;
  return out;
}`,
  python: `def exclude(limit, mode, first, last):
    out = ""
    count = 0
    n = 1
    if mode == 1:
        n = 2
    while n < limit:
        slot = n // 2
        if mode == 0 or n == 2 or marked[slot] == 0:
            offset = 1
            multiplier = 2
            ok = 1
            while offset < n and ok == 1:
                diff = n - offset
                pos = diff // 2
                if diff == 2 or (diff % 2 == 1 and marked[pos] == 0):
                    ok = 0
                offset = offset * multiplier
                if mode == 1:
                    multiplier += 1
            if ok == 1:
                count += 1
                if count >= first and (last == 0 or count <= last):
                    if out != "":
                        out += " "
                    out = f"{out}{n}"
        if n == 2:
            n = 3
        else:
            n += 2
    out += " "
    out = f"{out}{count}"
    return out`,
  go: `func exclude(limit int, mode int, first int, last int) string {
  out := ""
  count := 0
  n := 1
  if mode == 1 {
    n = 2
  }
  for n < limit {
    slot := n / 2
    if mode == 0 || n == 2 || marked[slot] == 0 {
      offset := 1
      multiplier := 2
      ok := 1
      for offset < n && ok == 1 {
        diff := n - offset
        pos := diff / 2
        if diff == 2 || (diff % 2 == 1 && marked[pos] == 0) {
          ok = 0
        }
        offset = offset * multiplier
        if mode == 1 {
          multiplier += 1
        }
      }
      if ok == 1 {
        count += 1
        if count >= first && (last == 0 || count <= last) {
          if out != "" {
            out += " "
          }
          out = fmt.Sprintf("%v%v", out, n)
        }
      }
    }
    if n == 2 {
      n = 3
    } else {
      n += 2
    }
  }
  out += " "
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
  rust: `fn exclude(limit: i64, mode: i64, first: i64, last: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 1;
  if mode == 1 {
    n = 2;
  }
  while n < limit {
    let slot = n / 2;
    if mode == 0 || n == 2 || marked[(slot) as usize] == 0 {
      let mut offset = 1;
      let mut multiplier = 2;
      let mut ok = 1;
      while offset < n && ok == 1 {
        let diff = n - offset;
        let pos = diff / 2;
        if diff == 2 || (diff % 2 == 1 && marked[(pos) as usize] == 0) {
          ok = 0;
        }
        offset = offset * multiplier;
        if mode == 1 {
          multiplier += 1;
        }
      }
      if ok == 1 {
        count += 1;
        if count >= first && (last == 0 || count <= last) {
          if out != "" {
            out.push_str(" ");
          }
          out = format!("{}{}", out, n);
        }
      }
    }
    if n == 2 {
      n = 3;
    } else {
      n += 2;
    }
  }
  out.push_str(" ");
  out = format!("{}{}", out, count);
  return out;
}`,
});
const factorials = [
  [2500, 1, 1, 0],
  [1000000, 1, 7875, 0],
];
const powers = [
  [4096, 0, 1, 50],
  [65536, 0, 1000, 1000],
  [300000, 0, 10000, 10000],
];
const erdos = {
  pageid: 13498,
  revision: 419899,
  ...sources,
  inputs: factorials,
  expected: factorials.map(checked),
};
const polignac = {
  pageid: 18189,
  revision: 419310,
  ...sources,
  inputs: powers,
  expected: powers.map(checked),
};
export const excludedSums = [erdos, polignac];
