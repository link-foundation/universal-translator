import { withSieve } from './odd-sieve.mjs';

// Each of the ten octal digits records the multiplicity of one
// decimal digit. No carry is possible below ten million.
const firstPairs =
  '1913 1931 18379 18397 19013 19031 25013 25031 34613 34631 35617 35671 35879 35897 36979 36997 37379 37397 37813 37831 40013 40031 40213 40231 40639 40693 45613 45631 48091 48109 49279 49297 51613 51631 55313 55331 56179 56197 56713 56731 58613 58631 63079 63097 63179 63197 64091 64109 65479 65497 66413 66431 74779 74797 75913 75931 76213 76231 76579 76597';
const ormiston = {
  pageid: 18397,
  revision: 417506,
  name: 'ormiston',
  inputs: [[1000], [10000], [100000], [1000000], [10000000]],
  expected: [
    '0',
    '1913 1931 1',
    ...[40, 382, 3722].map((n) => `${firstPairs} ${n}`),
  ],
  ...withSieve({
    javascript: `function ormiston(limit) {
  const weights = new Array(10).fill(0);
  weights[0] = 1;
  for (let d = 1; d < 10; d++) {
    weights[d] = weights[d - 1] * 8;
  }
  let prev = 2;
  let previous = weights[2];
  let out = "";
  let count = 0;
  for (let i = 1; i < half; i++) {
    if (marked[i] === 0) {
      const n = 2 * i + 1;
      let x = n;
      let key = 0;
      while (x > 0) {
        key += weights[x % 10];
        x = Math.floor(x / 10);
      }
      if (key === previous) {
        count += 1;
        if (count <= 30) {
          out = \`\${out}\${prev}\`;
          out += " ";
          out = \`\${out}\${n}\`;
          out += " ";
        }
      }
      previous = key;
      prev = n;
    }
  }
  out = \`\${out}\${count}\`;
  return out;
}`,
    python: `def ormiston(limit):
    weights = [0] * (10)
    weights[0] = 1
    for d in range(1, 10):
        weights[d] = weights[d - 1] * 8
    prev = 2
    previous = weights[2]
    out = ""
    count = 0
    for i in range(1, half):
        if marked[i] == 0:
            n = 2 * i + 1
            x = n
            key = 0
            while x > 0:
                key += weights[x % 10]
                x = x // 10
            if key == previous:
                count += 1
                if count <= 30:
                    out = f"{out}{prev}"
                    out += " "
                    out = f"{out}{n}"
                    out += " "
            previous = key
            prev = n
    out = f"{out}{count}"
    return out`,
    go: `func ormiston(limit int) string {
  weights := make([]int, 10)
  weights[0] = 1
  for d := 1; d < 10; d++ {
    weights[d] = weights[d - 1] * 8
  }
  prev := 2
  previous := weights[2]
  out := ""
  count := 0
  for i := 1; i < half; i++ {
    if marked[i] == 0 {
      n := 2 * i + 1
      x := n
      key := 0
      for x > 0 {
        key += weights[x % 10]
        x = x / 10
      }
      if key == previous {
        count += 1
        if count <= 30 {
          out = fmt.Sprintf("%v%v", out, prev)
          out += " "
          out = fmt.Sprintf("%v%v", out, n)
          out += " "
        }
      }
      previous = key
      prev = n
    }
  }
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
    rust: `fn ormiston(limit: i64) -> String {
  let mut weights = vec![0; (10) as usize];
  weights[(0) as usize] = 1;
  for d in 1..10 {
    weights[(d) as usize] = weights[(d - 1) as usize] * 8;
  }
  let mut prev = 2;
  let mut previous = weights[(2) as usize];
  let mut out = String::new();
  let mut count = 0;
  for i in 1..half {
    if marked[(i) as usize] == 0 {
      let n = 2 * i + 1;
      let mut x = n;
      let mut key = 0;
      while x > 0 {
        key += weights[(x % 10) as usize];
        x = x / 10;
      }
      if key == previous {
        count += 1;
        if count <= 30 {
          out = format!("{}{}", out, prev);
          out.push_str(" ");
          out = format!("{}{}", out, n);
          out.push_str(" ");
        }
      }
      previous = key;
      prev = n;
    }
  }
  out = format!("{}{}", out, count);
  return out;
}`,
  }),
};

// For a full period, the first return to 1 in the long division
// must pass through -1 exactly halfway around the cycle.
const through500 =
  '7 17 19 23 29 47 59 61 97 109 113 131 149 167 179 181 193 223 229 233 257 263 269 313 337 367 379 383 389 419 433 461 487 491 499';
const longPrimes = {
  pageid: 12038,
  revision: 419343,
  name: 'repetends',
  inputs: [[500], [1000], [2000], [4000], [8000], [16000], [32000], [64000]],
  expected: [35, 60, 116, 218, 390, 716, 1300, 2430].map(
    (n) => `${through500} ${n}`
  ),
  ...withSieve({
    javascript: `function repetends(limit) {
  let count = 0;
  let out = "";
  for (let i = 3; i < half; i++) {
    if (marked[i] === 0) {
      const n = 2 * i + 1;
      let r = 10 % n;
      let digits = 1;
      while (r !== 1 && r !== n - 1) {
        r = r * 10;
        r = r - Math.floor(r / n) * n;
        digits += 1;
      }
      if (r === n - 1 && 2 * digits === n - 1) {
        count += 1;
        if (n <= 500) {
          out = \`\${out}\${n}\`;
          out += " ";
        }
      }
    }
  }
  out = \`\${out}\${count}\`;
  return out;
}`,
    python: `def repetends(limit):
    count = 0
    out = ""
    for i in range(3, half):
        if marked[i] == 0:
            n = 2 * i + 1
            r = 10 % n
            digits = 1
            while r != 1 and r != n - 1:
                r = (r * 10) % n
                digits += 1
            if r == n - 1 and 2 * digits == n - 1:
                count += 1
                if n <= 500:
                    out = f"{out}{n}"
                    out += " "
    out = f"{out}{count}"
    return out`,
    go: `func repetends(limit int) string {
  count := 0
  out := ""
  for i := 3; i < half; i++ {
    if marked[i] == 0 {
      n := 2 * i + 1
      r := 10 % n
      digits := 1
      for r != 1 && r != n - 1 {
        r = (r * 10) % n
        digits += 1
      }
      if r == n - 1 && 2 * digits == n - 1 {
        count += 1
        if n <= 500 {
          out = fmt.Sprintf("%v%v", out, n)
          out += " "
        }
      }
    }
  }
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
    rust: `fn repetends(limit: i64) -> String {
  let mut count = 0;
  let mut out = String::new();
  for i in 3..half {
    if marked[(i) as usize] == 0 {
      let n = 2 * i + 1;
      let mut r = 10 % n;
      let mut digits = 1;
      while r != 1 && r != n - 1 {
        r = (r * 10) % n;
        digits += 1;
      }
      if r == n - 1 && 2 * digits == n - 1 {
        count += 1;
        if n <= 500 {
          out = format!("{}{}", out, n);
          out.push_str(" ");
        }
      }
    }
  }
  out = format!("{}{}", out, count);
  return out;
}`,
  }),
};

// Descending orders let us advance (p-n)! by a single factor.
// The largest product before reduction is below 10! * 11000².
const wilson = {
  pageid: 13749,
  revision: 417915,
  name: 'wilson',
  inputs: [[18], [11000]],
  expected: [
    '2 2 2 3 5 5 1 5 5 7 3 7 10 11 6 11 2 11 1 13 11 17 7 17 12',
    '2 2 2 3 5 5 1 5 5 7 3 7 10 11 6 11 2 11 1 13 11 17 7 17 5 47 2 107 9 541 1 563 10 1109 11 2713 2 4931 4 10429 20',
  ],
  ...withSieve({
    javascript: `function wilson(limit) {
  let count = 0;
  let out = "";
  for (let i = 0; i < half; i++) {
    if (i === 0 || marked[i] === 0) {
      let q = 2 * i + 1;
      if (i === 0) {
        q = 2;
      }
      const square = q * q;
      let n = 11;
      if (q < n) {
        n = q;
      }
      let large = 1;
      for (let j = 1; j < q - n + 1; j++) {
        large = (large * j) % square;
      }
      while (n > 0) {
        let small = 1;
        for (let k = 1; k < n; k++) {
          small = small * k;
        }
        let target = 1;
        if (n % 2 === 1) {
          target = square - 1;
        }
        if ((small * large) % square === target) {
          out = \`\${out}\${n}\`;
          out += " ";
          out = \`\${out}\${q}\`;
          out += " ";
          count += 1;
        }
        n -= 1;
        large = (large * (q - n)) % square;
      }
    }
  }
  out = \`\${out}\${count}\`;
  return out;
}`,
    python: `def wilson(limit):
    count = 0
    out = ""
    for i in range(0, half):
        if i == 0 or marked[i] == 0:
            q = 2 * i + 1
            if i == 0:
                q = 2
            square = q * q
            n = 11
            if q < n:
                n = q
            large = 1
            for j in range(1, q - n + 1):
                large = (large * j) % square
            while n > 0:
                small = 1
                for k in range(1, n):
                    small = small * k
                target = 1
                if n % 2 == 1:
                    target = square - 1
                if (small * large) % square == target:
                    out = f"{out}{n}"
                    out += " "
                    out = f"{out}{q}"
                    out += " "
                    count += 1
                n -= 1
                large = (large * (q - n)) % square
    out = f"{out}{count}"
    return out`,
    go: `func wilson(limit int) string {
  count := 0
  out := ""
  for i := 0; i < half; i++ {
    if i == 0 || marked[i] == 0 {
      q := 2 * i + 1
      if i == 0 {
        q = 2
      }
      square := q * q
      n := 11
      if q < n {
        n = q
      }
      large := 1
      for j := 1; j < q - n + 1; j++ {
        large = (large * j) % square
      }
      for n > 0 {
        small := 1
        for k := 1; k < n; k++ {
          small = small * k
        }
        target := 1
        if n % 2 == 1 {
          target = square - 1
        }
        if (small * large) % square == target {
          out = fmt.Sprintf("%v%v", out, n)
          out += " "
          out = fmt.Sprintf("%v%v", out, q)
          out += " "
          count += 1
        }
        n -= 1
        large = (large * (q - n)) % square
      }
    }
  }
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
    rust: `fn wilson(limit: i64) -> String {
  let mut count = 0;
  let mut out = String::new();
  for i in 0..half {
    if i == 0 || marked[(i) as usize] == 0 {
      let mut q = 2 * i + 1;
      if i == 0 {
        q = 2;
      }
      let square = q * q;
      let mut n = 11;
      if q < n {
        n = q;
      }
      let mut large = 1;
      for j in 1..q - n + 1 {
        large = (large * j) % square;
      }
      while n > 0 {
        let mut small = 1;
        for k in 1..n {
          small = small * k;
        }
        let mut target = 1;
        if n % 2 == 1 {
          target = square - 1;
        }
        if (small * large) % square == target {
          out = format!("{}{}", out, n);
          out.push_str(" ");
          out = format!("{}{}", out, q);
          out.push_str(" ");
          count += 1;
        }
        n -= 1;
        large = (large * (q - n)) % square;
      }
    }
  }
  out = format!("{}{}", out, count);
  return out;
}`,
  }),
};
export const primeRows = [ormiston, longPrimes, wilson];
