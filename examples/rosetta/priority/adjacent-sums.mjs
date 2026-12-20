// The references keep the previous divisor sum across block
// boundaries. Check them against adding every divisor separately to
// its multiples. The upper bound is checked before ranks are used.
const sums = new Uint32Array(500001);
for (let d = 1; d < sums.length; d++) {
  for (let n = d; n < sums.length; n += d) {
    sums[n] += d;
  }
}
const values = [];
for (let n = 1; n + 1 < sums.length; n++) {
  if (sums[n] === sums[n + 1]) {
    values.push(n);
  }
}
if (values.length < 50) {
  throw Error('Increase oracle limit');
}
const inputs = [
  [1, 7],
  [25, 4096],
  [50, 8192],
];
const task = {
  pageid: 21042,
  revision: 420733,
  inputs,
  expected: inputs.map(([rank]) => values.slice(0, rank).join(' ')),
  name: `adjacent`,
  javascript: `function adjacent(rank, width) {
  let out = "";
  let previous = 0;
  let count = 0;
  const sums = new Array(width).fill(0);
  let start = 1;
  while (count < rank) {
    const limit = start + width;
    for (let i = 0; i < width; i++) {
      sums[i] = 0;
    }
    let d = 1;
    while (d * d < limit) {
      let factor = Math.floor((start + d - 1) / d);
      if (factor < d) {
        factor = d;
      }
      while (d * factor < limit) {
        const index = d * factor - start;
        sums[index] += d;
        if (factor !== d) {
          sums[index] += factor;
        }
        factor += 1;
      }
      d += 1;
    }
    for (let j = 0; j < width; j++) {
      if (sums[j] === previous && count < rank) {
        if (count > 0) {
          out += " ";
        }
        const k = start + j - 1;
        out = \`\${out}\${k}\`;
        count += 1;
      }
      previous = sums[j];
    }
    start += width;
  }
  return out;
}`,
  python: `def adjacent(rank, width):
    out = ""
    previous = 0
    count = 0
    sums = [0] * (width)
    start = 1
    while count < rank:
        limit = start + width
        for i in range(0, width):
            sums[i] = 0
        d = 1
        while d * d < limit:
            factor = (start + d - 1) // d
            if factor < d:
                factor = d
            while d * factor < limit:
                index = d * factor - start
                sums[index] += d
                if factor != d:
                    sums[index] += factor
                factor += 1
            d += 1
        for j in range(0, width):
            if sums[j] == previous and count < rank:
                if count > 0:
                    out += " "
                k = start + j - 1
                out = f"{out}{k}"
                count += 1
            previous = sums[j]
        start += width
    return out`,
  go: `func adjacent(rank int, width int) string {
  out := ""
  previous := 0
  count := 0
  sums := make([]int, width)
  start := 1
  for count < rank {
    limit := start + width
    for i := 0; i < width; i++ {
      sums[i] = 0
    }
    d := 1
    for d * d < limit {
      factor := (start + d - 1) / d
      if factor < d {
        factor = d
      }
      for d * factor < limit {
        index := d * factor - start
        sums[index] += d
        if factor != d {
          sums[index] += factor
        }
        factor += 1
      }
      d += 1
    }
    for j := 0; j < width; j++ {
      if sums[j] == previous && count < rank {
        if count > 0 {
          out += " "
        }
        k := start + j - 1
        out = fmt.Sprintf("%v%v", out, k)
        count += 1
      }
      previous = sums[j]
    }
    start += width
  }
  return out
}`,
  rust: `fn adjacent(rank: i64, width: i64) -> String {
  let mut out = String::new();
  let mut previous = 0;
  let mut count = 0;
  let mut sums = vec![0; (width) as usize];
  let mut start = 1;
  while count < rank {
    let limit = start + width;
    for i in 0..width {
      sums[(i) as usize] = 0;
    }
    let mut d = 1;
    while d * d < limit {
      let mut factor = (start + d - 1) / d;
      if factor < d {
        factor = d;
      }
      while d * factor < limit {
        let index = d * factor - start;
        sums[(index) as usize] += d;
        if factor != d {
          sums[(index) as usize] += factor;
        }
        factor += 1;
      }
      d += 1;
    }
    for j in 0..width {
      if sums[(j) as usize] == previous && count < rank {
        if count > 0 {
          out.push_str(" ");
        }
        let k = start + j - 1;
        out = format!("{}{}", out, k);
        count += 1;
      }
      previous = sums[(j) as usize];
    }
    start += width;
  }
  return out;
}`,
};
export const adjacentSums = [task];
