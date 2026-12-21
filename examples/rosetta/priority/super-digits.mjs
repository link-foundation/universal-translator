// Compare with experiments/issue-57-session/super-d-oracle.mjs using BigInt.
// For the five rows n < 700000 and d*n^d < 10^36. In base 1000 every
// multiply plus carry stays below 700000000. A run of length >= 2 inside
// three decimal digits necessarily touches at least one edge of the block.
export const superDigits = {
  pageid: 12591,
  revision: 419376,
  inputs: [[2], [3], [4], [5], [6]],
  expected: [
    '19 31 69 81 105 106 107 119 127 131',
    '261 462 471 481 558 753 1036 1046 1471 1645',
    '1168 4972 7423 7752 8431 10267 11317 11487 11549 11680',
    '4602 5517 7539 12955 14555 20137 20379 26629 32767 35689',
    '27257 272570 302693 323576 364509 502785 513675 537771 676657 678146',
  ],
  name: 'findruns',
  javascript: `function findruns(d) {
  const low = new Array(1000).fill(0);
  const high = new Array(1000).fill(0);
  for (let b = 0; b < 1000; b++) {
    let v = b;
    while (v % 10 === d) {
      low[b] += 1;
      v = Math.floor(v / 10);
    }
    v = b;
    while (Math.floor(v / 100) === d) {
      high[b] += 1;
      v = (v % 100) * 10;
    }
  }
  const parts = new Array(12).fill(0);
  let out = "";
  let hits = 0;
  let n = 1;
  while (hits < 10) {
    let size = 1;
    parts[0] = d;
    for (let power = 0; power < d; power++) {
      let carry = 0;
      for (let j = 0; j < size; j++) {
        const product = parts[j] * n + carry;
        parts[j] = product % 1000;
        carry = Math.floor(product / 1000);
      }
      while (carry > 0) {
        parts[size] = carry % 1000;
        carry = Math.floor(carry / 1000);
        size += 1;
      }
    }
    let run = 0;
    for (let i = 0; i < size; i++) {
      const block = parts[i];
      run += low[block];
      if (run < d && low[block] < 3) {
        run = high[block];
      }
    }
    if (run >= d) {
      if (hits > 0) {
        out += " ";
      }
      out = \`\${out}\${n}\`;
      hits += 1;
    }
    n += 1;
  }
  return out;
}`,
  python: `def findruns(d):
    low = [0] * 1000
    high = [0] * 1000
    for b in range(0, 1000):
        v = b
        while v % 10 == d:
            low[b] += 1
            v = v // 10
        v = b
        while v // 100 == d:
            high[b] += 1
            v = (v % 100) * 10
    parts = [0] * 12
    out = ""
    hits = 0
    n = 1
    while hits < 10:
        size = 1
        parts[0] = d
        for power in range(0, d):
            carry = 0
            for j in range(0, size):
                product = parts[j] * n + carry
                parts[j] = product % 1000
                carry = product // 1000
            while carry > 0:
                parts[size] = carry % 1000
                carry = carry // 1000
                size += 1
        run = 0
        for i in range(0, size):
            block = parts[i]
            run += low[block]
            if run < d and low[block] < 3:
                run = high[block]
        if run >= d:
            if hits > 0:
                out += " "
            out = f"{out}{n}"
            hits += 1
        n += 1
    return out`,
  go: `func findruns(d int) string {
  low := make([]int, 1000)
  high := make([]int, 1000)
  for b := 0; b < 1000; b++ {
    v := b
    for v % 10 == d {
      low[b] += 1
      v = v / 10
    }
    v = b
    for v / 100 == d {
      high[b] += 1
      v = (v % 100) * 10
    }
  }
  parts := make([]int, 12)
  out := ""
  hits := 0
  n := 1
  for hits < 10 {
    size := 1
    parts[0] = d
    for power := 0; power < d; power++ {
      carry := 0
      for j := 0; j < size; j++ {
        product := parts[j] * n + carry
        parts[j] = product % 1000
        carry = product / 1000
      }
      for carry > 0 {
        parts[size] = carry % 1000
        carry = carry / 1000
        size += 1
      }
    }
    run := 0
    for i := 0; i < size; i++ {
      block := parts[i]
      run += low[block]
      if run < d && low[block] < 3 {
        run = high[block]
      }
    }
    if run >= d {
      if hits > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, n)
      hits += 1
    }
    n += 1
  }
  return out
}`,
  rust: `fn findruns(d: i64) -> String {
  let mut low = vec![0; 1000];
  let mut high = vec![0; 1000];
  for b in 0..1000 {
    let mut v = b;
    while v % 10 == d {
      low[b as usize] += 1;
      v = v / 10;
    }
    v = b;
    while v / 100 == d {
      high[b as usize] += 1;
      v = (v % 100) * 10;
    }
  }
  let mut parts = vec![0; 12];
  let mut out = String::new();
  let mut hits = 0;
  let mut n = 1;
  while hits < 10 {
    let mut size = 1;
    parts[0] = d;
    for power in 0..d {
      let mut carry = 0;
      for j in 0..size {
        let product = parts[j as usize] * n + carry;
        parts[j as usize] = product % 1000;
        carry = product / 1000;
      }
      while carry > 0 {
        parts[size as usize] = carry % 1000;
        carry = carry / 1000;
        size += 1;
      }
    }
    let mut run = 0;
    for i in 0..size {
      let block = parts[i as usize];
      run += low[block as usize];
      if run < d && low[block as usize] < 3 {
        run = high[block as usize];
      }
    }
    if run >= d {
      if hits > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, n);
      hits += 1;
    }
    n += 1;
  }
  return out;
}`,
};
