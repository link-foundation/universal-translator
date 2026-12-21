// Batch odd candidates in blocks, adding complementary divisor
// pairs. Check ranks with a direct calculation on each odd integer.
function expected([start, rank, list]) {
  const values = [];
  for (let n = start; values.length < rank; n += 2) {
    let sum = n > 1 ? 1 : 0;
    for (let d = 3; d * d <= n; d += 2) {
      if (n % d === 0) {
        sum += d + (n === d * d ? 0 : n / d);
      }
    }
    if (sum > n) {
      values.push(`${n} ${sum}`);
    }
  }
  return list ? values.join(' ') : values.at(-1);
}
const inputs = [
  [1, 25, 1],
  [1, 1000, 0],
  [1000000001, 1, 0],
];
const task = {
  pageid: 12364,
  revision: 420256,
  inputs,
  expected: inputs.map(expected),
  name: `abundant`,
  javascript: `function abundant(start, rank, list) {
  let out = "";
  let count = 0;
  let low = start;
  const sums = new Array(2048).fill(0);
  while (count < rank) {
    const high = low + 4094;
    for (let i = 0; i < 2048; i++) {
      sums[i] = 1;
    }
    let d = 3;
    while (d * d <= high) {
      let factor = Math.floor((low + d - 1) / d);
      if (factor < d) {
        factor = d;
      }
      if (factor % 2 === 0) {
        factor += 1;
      }
      while (d * factor <= high) {
        const index = Math.floor((d * factor - low) / 2);
        sums[index] += d;
        if (factor !== d) {
          sums[index] += factor;
        }
        factor += 2;
      }
      d += 2;
    }
    for (let j = 0; j < 2048; j++) {
      const n = low + 2 * j;
      const total = sums[j];
      if (total > n && count < rank) {
        count += 1;
        if (list === 1 || count === rank) {
          if (list === 1 && count > 1) {
            out += " ";
          }
          out = \`\${out}\${n}\`;
          out += " ";
          out = \`\${out}\${total}\`;
        }
      }
    }
    low += 4096;
  }
  return out;
}`,
  python: `def abundant(start, rank, list):
    out = ""
    count = 0
    low = start
    sums = [0] * (2048)
    while count < rank:
        high = low + 4094
        for i in range(0, 2048):
            sums[i] = 1
        d = 3
        while d * d <= high:
            factor = (low + d - 1) // d
            if factor < d:
                factor = d
            if factor % 2 == 0:
                factor += 1
            while d * factor <= high:
                index = (d * factor - low) // 2
                sums[index] += d
                if factor != d:
                    sums[index] += factor
                factor += 2
            d += 2
        for j in range(0, 2048):
            n = low + 2 * j
            total = sums[j]
            if total > n and count < rank:
                count += 1
                if list == 1 or count == rank:
                    if list == 1 and count > 1:
                        out += " "
                    out = f"{out}{n}"
                    out += " "
                    out = f"{out}{total}"
        low += 4096
    return out`,
  go: `func abundant(start int, rank int, list int) string {
  out := ""
  count := 0
  low := start
  sums := make([]int, 2048)
  for count < rank {
    high := low + 4094
    for i := 0; i < 2048; i++ {
      sums[i] = 1
    }
    d := 3
    for d * d <= high {
      factor := (low + d - 1) / d
      if factor < d {
        factor = d
      }
      if factor % 2 == 0 {
        factor += 1
      }
      for d * factor <= high {
        index := (d * factor - low) / 2
        sums[index] += d
        if factor != d {
          sums[index] += factor
        }
        factor += 2
      }
      d += 2
    }
    for j := 0; j < 2048; j++ {
      n := low + 2 * j
      total := sums[j]
      if total > n && count < rank {
        count += 1
        if list == 1 || count == rank {
          if list == 1 && count > 1 {
            out += " "
          }
          out = fmt.Sprintf("%v%v", out, n)
          out += " "
          out = fmt.Sprintf("%v%v", out, total)
        }
      }
    }
    low += 4096
  }
  return out
}`,
  rust: `fn abundant(start: i64, rank: i64, list: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut low = start;
  let mut sums = vec![0; (2048) as usize];
  while count < rank {
    let high = low + 4094;
    for i in 0..2048 {
      sums[(i) as usize] = 1;
    }
    let mut d = 3;
    while d * d <= high {
      let mut factor = (low + d - 1) / d;
      if factor < d {
        factor = d;
      }
      if factor % 2 == 0 {
        factor += 1;
      }
      while d * factor <= high {
        let index = (d * factor - low) / 2;
        sums[(index) as usize] += d;
        if factor != d {
          sums[(index) as usize] += factor;
        }
        factor += 2;
      }
      d += 2;
    }
    for j in 0..2048 {
      let n = low + 2 * j;
      let total = sums[(j) as usize];
      if total > n && count < rank {
        count += 1;
        if list == 1 || count == rank {
          if list == 1 && count > 1 {
            out.push_str(" ");
          }
          out = format!("{}{}", out, n);
          out.push_str(" ");
          out = format!("{}{}", out, total);
        }
      }
    }
    low += 4096;
  }
  return out;
}`,
};
export const abundantRanks = [task];
