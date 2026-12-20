// Grow all valid paths out from the one-digit primes. Check by
// scanning downward and removing one character at a time instead.
function prime(n) {
  if (n < 2) {
    return false;
  }
  for (let p = 2; p * p <= n; p++) {
    if (n % p === 0) {
      return false;
    }
  }
  return true;
}
function expected([limit, left]) {
  for (let n = limit - 1; n > 1; n--) {
    let s = String(n);
    if (s.includes('0')) {
      continue;
    }
    while (s && prime(Number(s))) {
      s = left ? s.slice(1) : s.slice(0, -1);
    }
    if (!s) {
      return String(n);
    }
  }
  return '0';
}
const inputs = [2, 10, 998, 7394, 1000000].flatMap((n) => [
  [n, 1],
  [n, 0],
]);
const task = {
  pageid: 5780,
  revision: 414556,
  inputs,
  expected: inputs.map(expected),
  name: `truncated`,
  javascript: `function truncated(limit, left) {
  let out = "";
  let best = 0;
  const pending = new Array(8192).fill(0);
  let size = 1;
  let head = 0;
  let scale = 1;
  while (head < size) {
    const prefix = pending[head];
    head += 1;
    while (scale <= prefix) {
      scale = scale * 10;
    }
    for (let d = 1; d < 10; d++) {
      let value = prefix * 10 + d;
      if (left === 1) {
        value = d * scale + prefix;
      }
      if (value > 1 && value < limit) {
        let p = 2;
        while (p * p <= value && value % p !== 0) {
          p += 1;
        }
        if (p * p > value) {
          pending[size] = value;
          size += 1;
          if (value > best) {
            best = value;
          }
        }
      }
    }
  }
  out = \`\${out}\${best}\`;
  return out;
}`,
  python: `def truncated(limit, left):
    out = ""
    best = 0
    pending = [0] * (8192)
    size = 1
    head = 0
    scale = 1
    while head < size:
        prefix = pending[head]
        head += 1
        while scale <= prefix:
            scale = scale * 10
        for d in range(1, 10):
            value = prefix * 10 + d
            if left == 1:
                value = d * scale + prefix
            if value > 1 and value < limit:
                p = 2
                while p * p <= value and value % p != 0:
                    p += 1
                if p * p > value:
                    pending[size] = value
                    size += 1
                    if value > best:
                        best = value
    out = f"{out}{best}"
    return out`,
  go: `func truncated(limit int, left int) string {
  out := ""
  best := 0
  pending := make([]int, 8192)
  size := 1
  head := 0
  scale := 1
  for head < size {
    prefix := pending[head]
    head += 1
    for scale <= prefix {
      scale = scale * 10
    }
    for d := 1; d < 10; d++ {
      value := prefix * 10 + d
      if left == 1 {
        value = d * scale + prefix
      }
      if value > 1 && value < limit {
        p := 2
        for p * p <= value && value % p != 0 {
          p += 1
        }
        if p * p > value {
          pending[size] = value
          size += 1
          if value > best {
            best = value
          }
        }
      }
    }
  }
  out = fmt.Sprintf("%v%v", out, best)
  return out
}`,
  rust: `fn truncated(limit: i64, left: i64) -> String {
  let mut out = String::new();
  let mut best = 0;
  let mut pending = vec![0; (8192) as usize];
  let mut size = 1;
  let mut head = 0;
  let mut scale = 1;
  while head < size {
    let prefix = pending[(head) as usize];
    head += 1;
    while scale <= prefix {
      scale = scale * 10;
    }
    for d in 1..10 {
      let mut value = prefix * 10 + d;
      if left == 1 {
        value = d * scale + prefix;
      }
      if value > 1 && value < limit {
        let mut p = 2;
        while p * p <= value && value % p != 0 {
          p += 1;
        }
        if p * p > value {
          pending[(size) as usize] = value;
          size += 1;
          if value > best {
            best = value;
          }
        }
      }
    }
  }
  out = format!("{}{}", out, best);
  return out;
}`,
};
export const truncatedDigits = [task];
