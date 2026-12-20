// Enumerate repunits multiplied by a digit, independently of
// the repeated division tests on each candidate in the references.
function expected([mode, limit]) {
  const values = new Set();
  for (let base = 2; base <= 10000; base++) {
    for (let unit = base + 1; unit <= 10000; unit = unit * base + 1) {
      for (let d = 1; d < base && d * unit <= 10000; d++) {
        if (d * unit > base + 1) {
          values.add(d * unit);
        }
      }
    }
  }
  const sorted = [...values]
    .sort((a, b) => a - b)
    .filter((n) => {
      if (mode === 0) {
        return true;
      }
      if (mode === 1) {
        return n % 2;
      }
      for (let p = 2; p * p <= n; p++) {
        if (n % p === 0) {
          return false;
        }
      }
      return true;
    });
  if (sorted.length < limit) {
    throw Error('Increase oracle bound');
  }
  return sorted.slice(0, limit).join(' ');
}
const inputs = [
  [0, 20],
  [1, 20],
  [2, 20],
];
const task = {
  pageid: 12478,
  revision: 420075,
  inputs,
  expected: inputs.map(expected),
  name: `repdigits`,
  javascript: `function repdigits(mode, limit) {
  let out = "";
  let n = 1;
  let count = 0;
  while (count < limit) {
    let eligible = 1;
    if (mode === 1 && n % 2 === 0) {
      eligible = 0;
    }
    if (mode === 2) {
      let p = 2;
      while (p * p <= n && eligible === 1) {
        if (n % p === 0) {
          eligible = 0;
        }
        p += 1;
      }
    }
    let base = 2;
    let found = 0;
    while (eligible === 1 && base < n - 1 && (mode !== 2 || base * base < n) && found === 0) {
      const digit = n % base;
      let left = n;
      while (left > 0 && left % base === digit) {
        left = Math.floor(left / base);
      }
      if (left === 0) {
        found = 1;
      }
      base += 1;
    }
    if (found === 1) {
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
  python: `def repdigits(mode, limit):
    out = ""
    n = 1
    count = 0
    while count < limit:
        eligible = 1
        if mode == 1 and n % 2 == 0:
            eligible = 0
        if mode == 2:
            p = 2
            while p * p <= n and eligible == 1:
                if n % p == 0:
                    eligible = 0
                p += 1
        base = 2
        found = 0
        while eligible == 1 and base < n - 1 and (mode != 2 or base * base < n) and found == 0:
            digit = n % base
            left = n
            while left > 0 and left % base == digit:
                left = left // base
            if left == 0:
                found = 1
            base += 1
        if found == 1:
            if count > 0:
                out += " "
            out = f"{out}{n}"
            count += 1
        n += 1
    return out`,
  go: `func repdigits(mode int, limit int) string {
  out := ""
  n := 1
  count := 0
  for count < limit {
    eligible := 1
    if mode == 1 && n % 2 == 0 {
      eligible = 0
    }
    if mode == 2 {
      p := 2
      for p * p <= n && eligible == 1 {
        if n % p == 0 {
          eligible = 0
        }
        p += 1
      }
    }
    base := 2
    found := 0
    for eligible == 1 && base < n - 1 && (mode != 2 || base * base < n) && found == 0 {
      digit := n % base
      left := n
      for left > 0 && left % base == digit {
        left = left / base
      }
      if left == 0 {
        found = 1
      }
      base += 1
    }
    if found == 1 {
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
  rust: `fn repdigits(mode: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut n = 1;
  let mut count = 0;
  while count < limit {
    let mut eligible = 1;
    if mode == 1 && n % 2 == 0 {
      eligible = 0;
    }
    if mode == 2 {
      let mut p = 2;
      while p * p <= n && eligible == 1 {
        if n % p == 0 {
          eligible = 0;
        }
        p += 1;
      }
    }
    let mut base = 2;
    let mut found = 0;
    while eligible == 1 && base < n - 1 && (mode != 2 || base * base < n) && found == 0 {
      let digit = n % base;
      let mut left = n;
      while left > 0 && left % base == digit {
        left = left / base;
      }
      if left == 0 {
        found = 1;
      }
      base += 1;
    }
    if found == 1 {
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
export const repeatedNumerals = [task];
