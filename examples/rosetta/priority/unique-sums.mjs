// Distinct positive pairwise differences characterize the same Sidon
// sets as distinct sums with repetition. For Ulam numbers, use two
// pointers rather than the programs' sum-frequency table.
function sidon(n) {
  const distances = new Set();
  const values = [];
  for (let x = 1; values.length < n; x++) {
    if (values.every((y) => !distances.has(x - y))) {
      for (const y of values) {
        distances.add(x - y);
      }
      values.push(x);
    }
  }
  return values;
}
function nth(n) {
  const list = [1, 2];
  for (let x = 3; list.length < n; x++) {
    let i = 0,
      j = list.length - 1,
      count = 0;
    while (i < j) {
      const sum = list[i] + list[j];
      if (sum === x) {
        count++;
      }
      if (sum <= x) {
        i++;
      }
      if (sum >= x) {
        j--;
      }
    }
    if (count === 1) {
      list.push(x);
    }
  }
  return String(list[n - 1]);
}
const sources = {
  name: 'sequence',
  javascript: `function sequence(first, n, mode, bound) {
  const values = new Array(n).fill(0);
  const sums = new Array(2 * bound + 1).fill(0);
  let count = 0;
  let x = 1;
  let out = "";
  while (count < n && x <= bound) {
    let take = 0;
    if (mode === 1) {
      take = 1;
      let j = 0;
      while (j < count && take === 1) {
        if (sums[x + values[j]] > 0) take = 0;
        j++;
      }
    } else if (x <= 2 || sums[x] === 1) take = 1;
    if (take === 1) {
      values[count] = x;
      for (let k = 0; k < count + mode; k++) {
        const index = x + values[k];
        sums[index]++;
      }
      count++;
      if (count >= first) {
        if (count > first) out += " ";
        out = \`\${out}\${x}\`;
      }
    }
    x++;
  }
  if (count < n) return "bound exceeded";
  return out;
}`,
  python: `def sequence(first, n, mode, bound):
    values = [0] * n
    sums = [0] * (2 * bound + 1)
    count = 0
    x = 1
    out = ""
    while count < n and x <= bound:
        take = 0
        if mode == 1:
            take = 1
            j = 0
            while j < count and take == 1:
                if sums[x + values[j]] > 0:
                    take = 0
                j += 1
        elif x <= 2 or sums[x] == 1:
            take = 1
        if take == 1:
            values[count] = x
            for k in range(count + mode):
                index = x + values[k]
                sums[index] += 1
            count += 1
            if count >= first:
                if count > first:
                    out += " "
                out = f"{out}{x}"
        x += 1
    if count < n:
        return "bound exceeded"
    return out`,
  go: `func sequence(first int, n int, mode int, bound int) string {
  values := make([]int, n)
  sums := make([]int, 2 * bound + 1)
  count := 0
  x := 1
  out := ""
  for count < n && x <= bound {
    take := 0
    if mode == 1 {
      take = 1
      j := 0
      for j < count && take == 1 {
        if sums[x + values[j]] > 0 { take = 0 }
        j++
      }
    } else if x <= 2 || sums[x] == 1 { take = 1 }
    if take == 1 {
      values[count] = x
      for k := 0; k < count + mode; k++ {
        index := x + values[k]
        sums[index]++
      }
      count++
      if count >= first {
        if count > first { out += " " }
        out = fmt.Sprintf("%v%v", out, x)
      }
    }
    x++
  }
  if count < n { return "bound exceeded" }
  return out
}`,
  rust: `fn sequence(first: i64, n: i64, mode: i64, bound: i64) -> String {
  let mut values = vec![0; n as usize];
  let mut sums = vec![0; (2 * bound + 1) as usize];
  let mut count = 0;
  let mut x = 1;
  let mut out = String::new();
  while count < n && x <= bound {
    let mut take = 0;
    if mode == 1 {
      take = 1;
      let mut j = 0;
      while j < count && take == 1 {
        if sums[(x + values[j as usize]) as usize] > 0 { take = 0; }
        j += 1;
      }
    } else if x <= 2 || sums[x as usize] == 1 { take = 1; }
    if take == 1 {
      values[count as usize] = x;
      for k in 0..count + mode {
        let index = x + values[k as usize];
        sums[index as usize] += 1;
      }
      count += 1;
      if count >= first {
        if count > first { out.push_str(" "); }
        out = format!("{}{}", out, x);
      }
    }
    x += 1;
  }
  if count < n { return String::from("bound exceeded"); }
  out
}`,
};
const ranges = [
  [1, 30, 1, 4096],
  [91, 100, 1, 32768],
];
const indices = [1, 2, 3, 7, 10, 50, 100, 500];
const mian = {
  pageid: 12270,
  revision: 417456,
  inputs: ranges,
  expected: ranges.map(([start, n]) =>
    sidon(n)
      .slice(start - 1)
      .join(' ')
  ),
  ...sources,
};
const ulam = {
  pageid: 13279,
  revision: 420678,
  inputs: indices.map((n) => [n, n, 0, 8192]),
  expected: indices.map(nth),
  ...sources,
};
export const uniqueSums = [mian, ulam];
