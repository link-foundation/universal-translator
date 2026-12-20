// The programs add contributions along multiples of each prime or
// prime power. Check the three sums by ordinary division on small
// integers, retaining all occurrences in a list for each number.
function factors(n) {
  const values = [];
  for (let d = 2; d * d <= n; d++) {
    while (n % d === 0) {
      values.push(d);
      n /= d;
    }
  }
  if (n > 1) {
    values.push(n);
  }
  return values;
}
function sum(ns) {
  return ns.reduce((a, b) => a + Number(b), 0);
}
function smiths(n) {
  const values = [];
  for (let x = 4; x < n; x++) {
    const list = factors(x);
    if (list.length > 1 && sum([...list.join('')]) === sum([...String(x)])) {
      values.push(x);
    }
  }
  return values.join(' ');
}
function pairs([limit, mode, n]) {
  const values = [];
  let previous = 0;
  for (let i = 2; i < limit && values.length < n; i++) {
    const list = factors(i);
    const total = sum(mode === 1 ? list : [...new Set(list)]);
    if (total === previous) {
      values.push(i - 1);
    }
    previous = total;
  }
  if (values.length !== n) {
    throw Error('Insufficient pairs');
  }
  return values.join(' ');
}
const sources = {
  name: `totals`,
  javascript: `function totals(limit, mode, n) {
  const sums = new Array(limit).fill(0);
  const composite = new Array(limit).fill(0);
  for (let p = 2; p < limit; p++) {
    if (composite[p] === 0) {
      let weight = p;
      if (mode === 0) {
        weight = 0;
        let x = p;
        while (x > 0) {
          weight += x % 10;
          x = Math.floor(x / 10);
        }
      }
      let stride = p;
      while (stride < limit) {
        let k = stride;
        while (k < limit) {
          sums[k] += weight;
          if (k > p) {
            composite[k] = 1;
          }
          k += stride;
        }
        if (mode === 2 || stride > Math.floor(limit / p)) {
          stride = limit;
        } else {
          stride = stride * p;
        }
      }
    }
  }
  let out = "";
  let count = 0;
  for (let i = 3; i < limit; i++) {
    let selected = 0;
    if (mode === 0) {
      let value = i;
      let total = 0;
      while (value > 0) {
        total += value % 10;
        value = Math.floor(value / 10);
      }
      if (composite[i] === 1 && total === sums[i]) {
        selected = i;
      }
    } else {
      if (sums[i] === sums[i - 1] && count < n) {
        selected = i - 1;
      }
    }
    if (selected > 0) {
      if (count > 0) {
        out += " ";
      }
      out = \`\${out}\${selected}\`;
      count += 1;
    }
  }
  return out;
}`,
  python: `def totals(limit, mode, n):
    sums = [0] * (limit)
    composite = [0] * (limit)
    for p in range(2, limit):
        if composite[p] == 0:
            weight = p
            if mode == 0:
                weight = 0
                x = p
                while x > 0:
                    weight += x % 10
                    x = x // 10
            stride = p
            while stride < limit:
                k = stride
                while k < limit:
                    sums[k] += weight
                    if k > p:
                        composite[k] = 1
                    k += stride
                if mode == 2 or stride > limit // p:
                    stride = limit
                else:
                    stride = stride * p
    out = ""
    count = 0
    for i in range(3, limit):
        selected = 0
        if mode == 0:
            value = i
            total = 0
            while value > 0:
                total += value % 10
                value = value // 10
            if composite[i] == 1 and total == sums[i]:
                selected = i
        else:
            if sums[i] == sums[i - 1] and count < n:
                selected = i - 1
        if selected > 0:
            if count > 0:
                out += " "
            out = f"{out}{selected}"
            count += 1
    return out`,
  go: `func totals(limit int, mode int, n int) string {
  sums := make([]int, limit)
  composite := make([]int, limit)
  for p := 2; p < limit; p++ {
    if composite[p] == 0 {
      weight := p
      if mode == 0 {
        weight = 0
        x := p
        for x > 0 {
          weight += x % 10
          x = x / 10
        }
      }
      stride := p
      for stride < limit {
        k := stride
        for k < limit {
          sums[k] += weight
          if k > p {
            composite[k] = 1
          }
          k += stride
        }
        if mode == 2 || stride > limit / p {
          stride = limit
        } else {
          stride = stride * p
        }
      }
    }
  }
  out := ""
  count := 0
  for i := 3; i < limit; i++ {
    selected := 0
    if mode == 0 {
      value := i
      total := 0
      for value > 0 {
        total += value % 10
        value = value / 10
      }
      if composite[i] == 1 && total == sums[i] {
        selected = i
      }
    } else {
      if sums[i] == sums[i - 1] && count < n {
        selected = i - 1
      }
    }
    if selected > 0 {
      if count > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, selected)
      count += 1
    }
  }
  return out
}`,
  rust: `fn totals(limit: i64, mode: i64, n: i64) -> String {
  let mut sums = vec![0; (limit) as usize];
  let mut composite = vec![0; (limit) as usize];
  for p in 2..limit {
    if composite[(p) as usize] == 0 {
      let mut weight = p;
      if mode == 0 {
        weight = 0;
        let mut x = p;
        while x > 0 {
          weight += x % 10;
          x = x / 10;
        }
      }
      let mut stride = p;
      while stride < limit {
        let mut k = stride;
        while k < limit {
          sums[(k) as usize] += weight;
          if k > p {
            composite[(k) as usize] = 1;
          }
          k += stride;
        }
        if mode == 2 || stride > limit / p {
          stride = limit;
        } else {
          stride = stride * p;
        }
      }
    }
  }
  let mut out = String::new();
  let mut count = 0;
  for i in 3..limit {
    let mut selected = 0;
    if mode == 0 {
      let mut value = i;
      let mut total = 0;
      while value > 0 {
        total += value % 10;
        value = value / 10;
      }
      if composite[(i) as usize] == 1 && total == sums[(i) as usize] {
        selected = i;
      }
    } else {
      if sums[(i) as usize] == sums[(i - 1) as usize] && count < n {
        selected = i - 1;
      }
    }
    if selected > 0 {
      if count > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, selected);
      count += 1;
    }
  }
  return out;
}`,
};
const smith = {
  pageid: 11108,
  revision: 419481,
  ...sources,
  inputs: [
    [167, 0, 0],
    [10000, 0, 0],
  ],
  expected: [smiths(167), smiths(10000)],
};
const cases = [
  [100000, 1, 30],
  [100000, 2, 30],
];
const ruth = {
  pageid: 14127,
  revision: 419118,
  ...sources,
  inputs: cases,
  expected: cases.map(pairs),
};
export const factorTotals = [smith, ruth];
