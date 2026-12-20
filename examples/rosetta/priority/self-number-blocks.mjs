// Count missing values in fixed 100,000-wide output ranges. A generator
// can only come from the current or preceding range. Check the first 100
// cells directly (at most ten digits), then use prefix counts.
const inputs = [
  [3, 1000],
  [50, 100000000],
];
const digits = (n) => [...String(n)].reduce((a, d) => a + Number(d), 0);
function expected([first, rank]) {
  const width = 100000;
  const marked = new Uint8Array(width + 100);
  const prefix = new Uint32Array(width + 1);
  for (let i = 0; i < width; i++) {
    marked[i + digits(i)] = 1;
    prefix[i + 1] = prefix[i] + 1 - marked[i];
  }
  let left = rank;
  const result = [];
  for (let block = 0; ; block++) {
    const shift = digits(block);
    const last = block ? digits(block - 1) : 0;
    const missing = (i) =>
      !marked[i - shift] && !(block > 0 && marked[width + i - last]);
    let total = prefix[width - shift] - prefix[100 - shift];
    for (let i = 0; i < 100; i++) {
      if (missing(i)) {
        total++;
      }
    }
    if (result.length >= first && left > total) {
      left -= total;
      continue;
    }
    for (let i = 0; i < width; i++) {
      if (!missing(i)) {
        continue;
      }
      const value = width * block + i;
      if (rank - left < first) {
        result.push(value);
      }
      if (--left === 0) {
        return [...result, value].join(' ');
      }
    }
  }
}
// For g = 10000*k + r, the image of the whole block is the image
// of r shifted by 10000*k + digitSum(k). Consecutive shifts differ
// by 10001 - 9*t for t trailing nines. Precompute counts for each
// width and overlap, then expand only the first and target blocks.
const task = {
  pageid: 13066,
  revision: 420071,
  inputs,
  expected: inputs.map(expected),
  name: `self_numbers`,
  javascript: `function self_numbers(first, rank) {
  let out = "";
  const generated = new Array(10040).fill(0);
  const missing = new Array(7).fill(0);
  const overlap = new Array(7).fill(0);
  for (let i = 0; i < 10000; i++) {
    let target = i;
    let r = i;
    while (r > 0) {
      target += r % 10;
      r = Math.floor(r / 10);
    }
    generated[target] = 1;
  }
  for (let t = 0; t < 7; t++) {
    const width = 10001 - 9 * t;
    for (let i = 0; i < width; i++) {
      if (generated[i] === 0) {
        missing[t] += 1;
      }
    }
    for (let i = 0; i < 10040 - width; i++) {
      if (generated[i] === 0 && generated[width + i] === 1) {
        overlap[t] += 1;
      }
    }
  }
  let block = 0;
  let base = 0;
  let seen = 0;
  let previous = 10040;
  let covered = 0;
  while (seen < rank) {
    let x = block;
    let nines = 0;
    while (x % 10 === 9) {
      x = Math.floor(x / 10);
      nines += 1;
    }
    const span = 10001 - 9 * nines;
    const size = missing[nines] - covered;
    if (seen < first || seen + size >= rank) {
      let offset = 0;
      while (offset < span && seen < rank) {
        if (generated[offset] === 0 && (previous + offset >= 10040 || generated[previous + offset] === 0)) {
          seen += 1;
          if (seen <= first || seen === rank) {
            if (seen > 1) {
              out += " ";
            }
            const value = base + offset;
            out = \`\${out}\${value}\`;
          }
        }
        offset += 1;
      }
    } else {
      seen += size;
    }
    block += 1;
    base += span;
    previous = span;
    covered = overlap[nines];
  }
  return out;
}`,
  python: `def self_numbers(first, rank):
    out = ""
    generated = [0] * (10040)
    missing = [0] * (7)
    overlap = [0] * (7)
    for i in range(0, 10000):
        target = i
        r = i
        while r > 0:
            target += r % 10
            r = r // 10
        generated[target] = 1
    for t in range(0, 7):
        width = 10001 - 9 * t
        for i in range(0, width):
            if generated[i] == 0:
                missing[t] += 1
        for i in range(0, 10040 - width):
            if generated[i] == 0 and generated[width + i] == 1:
                overlap[t] += 1
    block = 0
    base = 0
    seen = 0
    previous = 10040
    covered = 0
    while seen < rank:
        x = block
        nines = 0
        while x % 10 == 9:
            x = x // 10
            nines += 1
        span = 10001 - 9 * nines
        size = missing[nines] - covered
        if seen < first or seen + size >= rank:
            offset = 0
            while offset < span and seen < rank:
                if generated[offset] == 0 and (previous + offset >= 10040 or generated[previous + offset] == 0):
                    seen += 1
                    if seen <= first or seen == rank:
                        if seen > 1:
                            out += " "
                        value = base + offset
                        out = f"{out}{value}"
                offset += 1
        else:
            seen += size
        block += 1
        base += span
        previous = span
        covered = overlap[nines]
    return out`,
  go: `func self_numbers(first int, rank int) string {
  out := ""
  generated := make([]int, 10040)
  missing := make([]int, 7)
  overlap := make([]int, 7)
  for i := 0; i < 10000; i++ {
    target := i
    r := i
    for r > 0 {
      target += r % 10
      r = r / 10
    }
    generated[target] = 1
  }
  for t := 0; t < 7; t++ {
    width := 10001 - 9 * t
    for i := 0; i < width; i++ {
      if generated[i] == 0 {
        missing[t] += 1
      }
    }
    for i := 0; i < 10040 - width; i++ {
      if generated[i] == 0 && generated[width + i] == 1 {
        overlap[t] += 1
      }
    }
  }
  block := 0
  base := 0
  seen := 0
  previous := 10040
  covered := 0
  for seen < rank {
    x := block
    nines := 0
    for x % 10 == 9 {
      x = x / 10
      nines += 1
    }
    span := 10001 - 9 * nines
    size := missing[nines] - covered
    if seen < first || seen + size >= rank {
      offset := 0
      for offset < span && seen < rank {
        if generated[offset] == 0 && (previous + offset >= 10040 || generated[previous + offset] == 0) {
          seen += 1
          if seen <= first || seen == rank {
            if seen > 1 {
              out += " "
            }
            value := base + offset
            out = fmt.Sprintf("%v%v", out, value)
          }
        }
        offset += 1
      }
    } else {
      seen += size
    }
    block += 1
    base += span
    previous = span
    covered = overlap[nines]
  }
  return out
}`,
  rust: `fn self_numbers(first: i64, rank: i64) -> String {
  let mut out = String::new();
  let mut generated = vec![0; (10040) as usize];
  let mut missing = vec![0; (7) as usize];
  let mut overlap = vec![0; (7) as usize];
  for i in 0..10000 {
    let mut target = i;
    let mut r = i;
    while r > 0 {
      target += r % 10;
      r = r / 10;
    }
    generated[(target) as usize] = 1;
  }
  for t in 0..7 {
    let width = 10001 - 9 * t;
    for i in 0..width {
      if generated[(i) as usize] == 0 {
        missing[(t) as usize] += 1;
      }
    }
    for i in 0..10040 - width {
      if generated[(i) as usize] == 0 && generated[(width + i) as usize] == 1 {
        overlap[(t) as usize] += 1;
      }
    }
  }
  let mut block = 0;
  let mut base = 0;
  let mut seen = 0;
  let mut previous = 10040;
  let mut covered = 0;
  while seen < rank {
    let mut x = block;
    let mut nines = 0;
    while x % 10 == 9 {
      x = x / 10;
      nines += 1;
    }
    let span = 10001 - 9 * nines;
    let size = missing[(nines) as usize] - covered;
    if seen < first || seen + size >= rank {
      let mut offset = 0;
      while offset < span && seen < rank {
        if generated[(offset) as usize] == 0 && (previous + offset >= 10040 || generated[(previous + offset) as usize] == 0) {
          seen += 1;
          if seen <= first || seen == rank {
            if seen > 1 {
              out.push_str(" ");
            }
            let value = base + offset;
            out = format!("{}{}", out, value);
          }
        }
        offset += 1;
      }
    } else {
      seen += size;
    }
    block += 1;
    base += span;
    previous = span;
    covered = overlap[(nines) as usize];
  }
  return out;
}`,
};
export const selfNumberBlocks = [task];
