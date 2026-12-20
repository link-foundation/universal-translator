// Enumerate digit multiplicities recursively, recomputing the sum from
// the result's decimal text. The programs use ascending digit vectors
// and encode multiplicities as one decimal place per digit (n <= 9).
function values(n) {
  const found = new Set();
  function distribute(d, remaining, sum) {
    if (d === 0) {
      const digits = String(sum);
      if (
        digits.length === n &&
        [...digits].reduce((s, c) => s + Number(c) ** n, 0) === sum
      ) {
        found.add(sum);
      }
      return;
    }
    for (let i = 0; i <= remaining; i++) {
      distribute(d - 1, remaining - i, sum + i * d ** n);
    }
  }
  distribute(9, n, 0);
  return [...found].sort((a, b) => a - b);
}
const rows = Array.from({ length: 9 }, (_, i) => values(i + 1));
const sources = {
  name: 'powers',
  javascript: `function powers(first, last, limit) {
  let out = "";
  let used = 0;
  let capacity = 1;
  for (let n = 1; n < last + 1; n++) {
    capacity = Math.floor(capacity * (n + 9) / n);
    if (n >= first && used < limit) {
      const weights = new Array(10).fill(0);
      const places = new Array(10).fill(0);
      let unit = 1;
      for (let d = 0; d < 10; d++) {
        places[d] = unit;
        unit *= 10;
        let power = 1;
        for (let p = 0; p < n; p++) power *= d;
        weights[d] = power;
      }
      const digits = new Array(n).fill(0);
      const hits = new Array(capacity).fill(0);
      let count = 0;
      let pos = 0;
      while (pos >= 0) {
        let sum = 0;
        let code = 0;
        for (let i = 0; i < n; i++) {
          sum += weights[digits[i]];
          code += places[digits[i]];
        }
        let value = sum;
        if (value === 0) code--;
        while (value > 0) {
          code -= places[value % 10];
          value = Math.floor(value / 10);
        }
        if (code === 0 && sum < 1000000000) {
          let at = count;
          while (at > 0 && hits[at - 1] > sum) {
            hits[at] = hits[at - 1];
            at--;
          }
          hits[at] = sum;
          count++;
        }
        pos = n - 1;
        while (pos >= 0 && digits[pos] === 9) pos--;
        if (pos >= 0) {
          const next = digits[pos] + 1;
          for (let j = pos; j < n; j++) digits[j] = next;
        }
      }
      for (let k = 0; k < count; k++) {
        if (used < limit) {
          if (used > 0) out += " ";
          const item = hits[k];
          out = \`\${out}\${item}\`;
          used++;
        }
      }
    }
  }
  return out;
}`,
  python: `def powers(first, last, limit):
    out = ""
    used = 0
    capacity = 1
    for n in range(1, last + 1):
        capacity = capacity * (n + 9) // n
        if n >= first and used < limit:
            weights = [0] * 10
            places = [0] * 10
            unit = 1
            for d in range(10):
                places[d] = unit
                unit *= 10
                power = 1
                for p in range(n):
                    power *= d
                weights[d] = power
            digits = [0] * n
            hits = [0] * capacity
            count = 0
            pos = 0
            while pos >= 0:
                total = 0
                code = 0
                for i in range(n):
                    total += weights[digits[i]]
                    code += places[digits[i]]
                value = total
                if value == 0:
                    code -= 1
                while value > 0:
                    code -= places[value % 10]
                    value = value // 10
                if code == 0 and total < 1000000000:
                    at = count
                    while at > 0 and hits[at - 1] > total:
                        hits[at] = hits[at - 1]
                        at -= 1
                    hits[at] = total
                    count += 1
                pos = n - 1
                while pos >= 0 and digits[pos] == 9:
                    pos -= 1
                if pos >= 0:
                    following = digits[pos] + 1
                    for j in range(pos, n):
                        digits[j] = following
            for k in range(count):
                if used < limit:
                    if used > 0:
                        out += " "
                    item = hits[k]
                    out = f"{out}{item}"
                    used += 1
    return out`,
  go: `func powers(first int, last int, limit int) string {
  out := ""
  used := 0
  capacity := 1
  for n := 1; n < last + 1; n++ {
    capacity = capacity * (n + 9) / n
    if n >= first && used < limit {
      weights := make([]int, 10)
      places := make([]int, 10)
      unit := 1
      for d := 0; d < 10; d++ {
        places[d] = unit
        unit *= 10
        power := 1
        for p := 0; p < n; p++ { power *= d }
        weights[d] = power
      }
      digits := make([]int, n)
      hits := make([]int, capacity)
      count := 0
      pos := 0
      for pos >= 0 {
        sum := 0
        code := 0
        for i := 0; i < n; i++ {
          sum += weights[digits[i]]
          code += places[digits[i]]
        }
        value := sum
        if value == 0 { code-- }
        for value > 0 {
          code -= places[value % 10]
          value = value / 10
        }
        if code == 0 && sum < 1000000000 {
          at := count
          for at > 0 && hits[at - 1] > sum {
            hits[at] = hits[at - 1]
            at--
          }
          hits[at] = sum
          count++
        }
        pos = n - 1
        for pos >= 0 && digits[pos] == 9 { pos-- }
        if pos >= 0 {
          next := digits[pos] + 1
          for j := pos; j < n; j++ { digits[j] = next }
        }
      }
      for k := 0; k < count; k++ {
        if used < limit {
          if used > 0 { out += " " }
          item := hits[k]
          out = fmt.Sprintf("%v%v", out, item)
          used++
        }
      }
    }
  }
  return out
}`,
  rust: `fn powers(first: i64, last: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut used = 0;
  let mut capacity = 1;
  for n in 1..last + 1 {
    capacity = capacity * (n + 9) / n;
    if n >= first && used < limit {
      let mut weights = vec![0; 10];
      let mut places = vec![0; 10];
      let mut unit: i64 = 1;
      for d in 0..10 {
        places[d as usize] = unit;
        unit *= 10;
        let mut power = 1;
        for _p in 0..n { power *= d; }
        weights[d as usize] = power;
      }
      let mut digits = vec![0; n as usize];
      let mut hits = vec![0; capacity as usize];
      let mut count = 0;
      let mut pos = 0;
      while pos >= 0 {
        let mut sum: i64 = 0;
        let mut code = 0;
        for i in 0..n {
          sum += weights[digits[i as usize] as usize];
          code += places[digits[i as usize] as usize];
        }
        let mut value = sum;
        if value == 0 { code -= 1; }
        while value > 0 {
          code -= places[(value % 10) as usize];
          value = value / 10;
        }
        if code == 0 && sum < 1000000000 {
          let mut at = count;
          while at > 0 && hits[(at - 1) as usize] > sum {
            hits[at as usize] = hits[(at - 1) as usize];
            at -= 1;
          }
          hits[at as usize] = sum;
          count += 1;
        }
        pos = n - 1;
        while pos >= 0 && digits[pos as usize] == 9 { pos -= 1; }
        if pos >= 0 {
          let next = digits[pos as usize] + 1;
          for j in pos..n { digits[j as usize] = next; }
        }
      }
      for k in 0..count {
        if used < limit {
          if used > 0 { out.push_str(" "); }
          let item = hits[k as usize];
          out = format!("{}{}", out, item);
          used += 1;
        }
      }
    }
  }
  out
}`,
};
const own = {
  pageid: 13947,
  revision: 417508,
  inputs: rows.slice(2).map((_, i) => [i + 3, i + 3, 100000]),
  expected: rows.slice(2).map((row) => row.join(' ')),
  ...sources,
};
const narcissistic = {
  pageid: 9987,
  revision: 419248,
  inputs: [
    [1, 9, 25],
    [1, 1, 1],
  ],
  expected: [rows.flat().slice(0, 25).join(' '), '0'],
  ...sources,
};
export const armstrongSums = [own, narcissistic];
