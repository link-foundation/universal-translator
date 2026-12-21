// Mark multiples of prime squares in the oracle. The references use
// a segmented sieve over all squares and timestamp each visited cell.
function expected([first, last, list]) {
  const limit = Math.floor(Math.sqrt(last));
  const composite = new Uint8Array(limit + 1),
    excluded = new Uint8Array(last - first + 1);
  for (let p = 2; p <= limit; p++) {
    if (composite[p]) {
      continue;
    }
    for (let i = p * p; i <= limit; i += p) {
      composite[i] = 1;
    }
    const step = p * p;
    for (let i = Math.ceil(first / step) * step; i <= last; i += step) {
      excluded[i - first] = 1;
    }
  }
  if (!list) {
    return String(excluded.length - excluded.reduce((a, b) => a + b, 0));
  }
  return Array.from(excluded, (_, i) => first + i)
    .filter((_, i) => !excluded[i])
    .join(' ');
}
const inputs = [
  [1, 145, 1],
  [1000000000000, 1000000000145, 1],
  ...[100, 1000, 10000, 100000, 1000000].map((last) => [1, last, 0]),
];
const task = {
  pageid: 12002,
  revision: 417646,
  inputs,
  expected: inputs.map(expected),
  name: `squarefree`,
  javascript: `function squarefree(first, last, list) {
  let out = "";
  let count = 0;
  const marked = new Array(8192).fill(0);
  let start = first;
  while (start <= last) {
    let stop = start + 8191;
    if (stop > last) {
      stop = last;
    }
    let d = 2;
    while (d * d <= stop) {
      const step = d * d;
      let pos = Math.floor((start + step - 1) / step) * step;
      while (pos <= stop) {
        marked[pos - start] = start;
        pos += step;
      }
      d += 1;
    }
    for (let n = start; n < stop + 1; n++) {
      if (marked[n - start] !== start) {
        if (list === 1) {
          if (count > 0) {
            out += " ";
          }
          out = \`\${out}\${n}\`;
        }
        count += 1;
      }
    }
    start += 8192;
  }
  if (list === 0) {
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def squarefree(first, last, list):
    out = ""
    count = 0
    marked = [0] * (8192)
    start = first
    while start <= last:
        stop = start + 8191
        if stop > last:
            stop = last
        d = 2
        while d * d <= stop:
            step = d * d
            pos = (start + step - 1) // step * step
            while pos <= stop:
                marked[pos - start] = start
                pos += step
            d += 1
        for n in range(start, stop + 1):
            if marked[n - start] != start:
                if list == 1:
                    if count > 0:
                        out += " "
                    out = f"{out}{n}"
                count += 1
        start += 8192
    if list == 0:
        out = f"{out}{count}"
    return out`,
  go: `func squarefree(first int, last int, list int) string {
  out := ""
  count := 0
  marked := make([]int, 8192)
  start := first
  for start <= last {
    stop := start + 8191
    if stop > last {
      stop = last
    }
    d := 2
    for d * d <= stop {
      step := d * d
      pos := (start + step - 1) / step * step
      for pos <= stop {
        marked[pos - start] = start
        pos += step
      }
      d += 1
    }
    for n := start; n < stop + 1; n++ {
      if marked[n - start] != start {
        if list == 1 {
          if count > 0 {
            out += " "
          }
          out = fmt.Sprintf("%v%v", out, n)
        }
        count += 1
      }
    }
    start += 8192
  }
  if list == 0 {
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn squarefree(first: i64, last: i64, list: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut marked = vec![0; (8192) as usize];
  let mut start = first;
  while start <= last {
    let mut stop = start + 8191;
    if stop > last {
      stop = last;
    }
    let mut d = 2;
    while d * d <= stop {
      let step = d * d;
      let mut pos = (start + step - 1) / step * step;
      while pos <= stop {
        marked[(pos - start) as usize] = start;
        pos += step;
      }
      d += 1;
    }
    for n in start..stop + 1 {
      if marked[(n - start) as usize] != start {
        if list == 1 {
          if count > 0 {
            out.push_str(" ");
          }
          out = format!("{}{}", out, n);
        }
        count += 1;
      }
    }
    start += 8192;
  }
  if list == 0 {
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
export const squarefreeRanges = [task];
