import { table, withSieve } from './odd-sieve.mjs';
// Width one counts primes without a neighbor six away. Test the
// upper neighbor even when it lies outside the reporting interval.
const bound = 1000035;
const { primes, isPrime } = table(bound + 6);
function groups(width) {
  const hits = [];
  for (const p of primes) {
    if (p + 6 * (width - 1) >= bound) {
      break;
    }
    const group = Array.from({ length: width }, (_, i) => p + 6 * i);
    if (width === 1 && (isPrime(p - 6) || isPrime(p + 6))) {
      continue;
    }
    if (group.every(isPrime)) {
      hits.push(group);
    }
  }
  return [hits.length, ...hits.slice(width === 1 ? -10 : -5).flat()].join(' ');
}
const widths = [1, 2, 3, 4, 5];
const six = {
  pageid: 12095,
  revision: 418463,
  inputs: widths.map((width) => [bound + 6, width]),
  expected: widths.map(groups),
  ...withSieve({
    name: `groups`,
    javascript: `function groups(limit, width) {
  const ring = new Array(10).fill(0);
  let count = 0;
  let capacity = 5;
  if (width === 1) {
    ring[0] = 2;
    count = 1;
    capacity = 10;
  }
  for (let i = 1; i < half - 3 * width; i++) {
    if (marked[i] === 0) {
      let ok = 1;
      if (width === 1) {
        if (marked[i + 3] === 0 || (i >= 3 && marked[i - 3] === 0)) {
          ok = 0;
        }
      } else {
        for (let j = 1; j < width; j++) {
          if (marked[i + 3 * j] !== 0) {
            ok = 0;
          }
        }
      }
      if (ok === 1) {
        ring[count % capacity] = 2 * i + 1;
        count += 1;
      }
    }
  }
  let out = "";
  out = \`\${out}\${count}\`;
  let start = 0;
  if (count > capacity) {
    start = count - capacity;
  }
  for (let t = start; t < count; t++) {
    for (let offset = 0; offset < width; offset++) {
      const term = ring[t % capacity] + offset * 6;
      out += " ";
      out = \`\${out}\${term}\`;
    }
  }
  return out;
}`,
    python: `def groups(limit, width):
    ring = [0] * (10)
    count = 0
    capacity = 5
    if width == 1:
        ring[0] = 2
        count = 1
        capacity = 10
    for i in range(1, half - 3 * width):
        if marked[i] == 0:
            ok = 1
            if width == 1:
                if marked[i + 3] == 0 or (i >= 3 and marked[i - 3] == 0):
                    ok = 0
            else:
                for j in range(1, width):
                    if marked[i + 3 * j] != 0:
                        ok = 0
            if ok == 1:
                ring[count % capacity] = 2 * i + 1
                count += 1
    out = ""
    out = f"{out}{count}"
    start = 0
    if count > capacity:
        start = count - capacity
    for t in range(start, count):
        for offset in range(0, width):
            term = ring[t % capacity] + offset * 6
            out += " "
            out = f"{out}{term}"
    return out`,
    go: `func groups(limit int, width int) string {
  ring := make([]int, 10)
  count := 0
  capacity := 5
  if width == 1 {
    ring[0] = 2
    count = 1
    capacity = 10
  }
  for i := 1; i < half - 3 * width; i++ {
    if marked[i] == 0 {
      ok := 1
      if width == 1 {
        if marked[i + 3] == 0 || (i >= 3 && marked[i - 3] == 0) {
          ok = 0
        }
      } else {
        for j := 1; j < width; j++ {
          if marked[i + 3 * j] != 0 {
            ok = 0
          }
        }
      }
      if ok == 1 {
        ring[count % capacity] = 2 * i + 1
        count += 1
      }
    }
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, count)
  start := 0
  if count > capacity {
    start = count - capacity
  }
  for t := start; t < count; t++ {
    for offset := 0; offset < width; offset++ {
      term := ring[t % capacity] + offset * 6
      out += " "
      out = fmt.Sprintf("%v%v", out, term)
    }
  }
  return out
}`,
    rust: `fn groups(limit: i64, width: i64) -> String {
  let mut ring = vec![0; (10) as usize];
  let mut count = 0;
  let mut capacity = 5;
  if width == 1 {
    ring[(0) as usize] = 2;
    count = 1;
    capacity = 10;
  }
  for i in 1..half - 3 * width {
    if marked[(i) as usize] == 0 {
      let mut ok = 1;
      if width == 1 {
        if marked[(i + 3) as usize] == 0 || (i >= 3 && marked[(i - 3) as usize] == 0) {
          ok = 0;
        }
      } else {
        for j in 1..width {
          if marked[(i + 3 * j) as usize] != 0 {
            ok = 0;
          }
        }
      }
      if ok == 1 {
        ring[(count % capacity) as usize] = 2 * i + 1;
        count += 1;
      }
    }
  }
  let mut out = String::new();
  out = format!("{}{}", out, count);
  let mut start = 0;
  if count > capacity {
    start = count - capacity;
  }
  for t in start..count {
    for offset in 0..width {
      let term = ring[(t % capacity) as usize] + offset * 6;
      out.push_str(" ");
      out = format!("{}{}", out, term);
    }
  }
  return out;
}`,
  }),
};
export const sixNeighbors = [six];
