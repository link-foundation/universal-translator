import { table, withSieve } from './odd-sieve.mjs';
// Expand a partial wheel by repetition. Removing products in
// descending order preserves the factors needed for later removals.
const limits = [2, 3, 4, 5, 6, 25, 49, 150];
const wheel = {
  pageid: 18063,
  revision: 418679,
  inputs: limits.map((n) => [n]),
  expected: limits.map((n) => table(n + 1).primes.join(' ')),
  name: `wheel`,
  javascript: `function wheel(limit) {
  const slots = new Array(limit + 1).fill(0);
  slots[1] = 1;
  let span = 1;
  let prime = 2;
  let out = "";
  while (prime * prime <= limit) {
    let end = span * prime;
    if (end > limit) {
      end = limit;
    }
    for (let i = span + 1; i < end + 1; i++) {
      slots[i] = slots[i - span];
    }
    let j = Math.floor(end / prime);
    while (j > 0) {
      if (slots[j] === 1) {
        slots[j * prime] = 0;
      }
      j -= 1;
    }
    if (out !== "") {
      out += " ";
    }
    out = \`\${out}\${prime}\`;
    span = end;
    prime += 1;
    while (prime <= span && slots[prime] === 0) {
      prime += 1;
    }
  }
  for (let k = span + 1; k < limit + 1; k++) {
    slots[k] = slots[k - span];
  }
  for (let x = 2; x < limit + 1; x++) {
    if (slots[x] === 1) {
      if (out !== "") {
        out += " ";
      }
      out = \`\${out}\${x}\`;
    }
  }
  return out;
}`,
  python: `def wheel(limit):
    slots = [0] * (limit + 1)
    slots[1] = 1
    span = 1
    prime = 2
    out = ""
    while prime * prime <= limit:
        end = span * prime
        if end > limit:
            end = limit
        for i in range(span + 1, end + 1):
            slots[i] = slots[i - span]
        j = end // prime
        while j > 0:
            if slots[j] == 1:
                slots[j * prime] = 0
            j -= 1
        if out != "":
            out += " "
        out = f"{out}{prime}"
        span = end
        prime += 1
        while prime <= span and slots[prime] == 0:
            prime += 1
    for k in range(span + 1, limit + 1):
        slots[k] = slots[k - span]
    for x in range(2, limit + 1):
        if slots[x] == 1:
            if out != "":
                out += " "
            out = f"{out}{x}"
    return out`,
  go: `func wheel(limit int) string {
  slots := make([]int, limit + 1)
  slots[1] = 1
  span := 1
  prime := 2
  out := ""
  for prime * prime <= limit {
    end := span * prime
    if end > limit {
      end = limit
    }
    for i := span + 1; i < end + 1; i++ {
      slots[i] = slots[i - span]
    }
    j := end / prime
    for j > 0 {
      if slots[j] == 1 {
        slots[j * prime] = 0
      }
      j -= 1
    }
    if out != "" {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, prime)
    span = end
    prime += 1
    for prime <= span && slots[prime] == 0 {
      prime += 1
    }
  }
  for k := span + 1; k < limit + 1; k++ {
    slots[k] = slots[k - span]
  }
  for x := 2; x < limit + 1; x++ {
    if slots[x] == 1 {
      if out != "" {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, x)
    }
  }
  return out
}`,
  rust: `fn wheel(limit: i64) -> String {
  let mut slots = vec![0; (limit + 1) as usize];
  slots[(1) as usize] = 1;
  let mut span = 1;
  let mut prime = 2;
  let mut out = String::new();
  while prime * prime <= limit {
    let mut end = span * prime;
    if end > limit {
      end = limit;
    }
    for i in span + 1..end + 1 {
      slots[(i) as usize] = slots[(i - span) as usize];
    }
    let mut j = end / prime;
    while j > 0 {
      if slots[(j) as usize] == 1 {
        slots[(j * prime) as usize] = 0;
      }
      j -= 1;
    }
    if out != "" {
      out.push_str(" ");
    }
    out = format!("{}{}", out, prime);
    span = end;
    prime += 1;
    while prime <= span && slots[(prime) as usize] == 0 {
      prime += 1;
    }
  }
  for k in span + 1..limit + 1 {
    slots[(k) as usize] = slots[(k - span) as usize];
  }
  for x in 2..limit + 1 {
    if slots[(x) as usize] == 1 {
      if out != "" {
        out.push_str(" ");
      }
      out = format!("{}{}", out, x);
    }
  }
  return out;
}`,
};
// Check running sums by enumerating windows longest first. The
// search bound limits each term. Their sum may exceed that bound.
function longest([limit, bound]) {
  const { primes, isPrime } = table(limit);
  const terms = primes.filter((x) => x < bound);
  if (terms.reduce((a, b) => a + b) >= limit) {
    throw Error('Insufficient sieve');
  }
  for (let size = terms.length; size > 0; size--) {
    for (let i = 0; i + size <= terms.length; i++) {
      const slice = terms.slice(i, i + size);
      if (isPrime(slice.reduce((a, b) => a + b))) {
        return slice.join(' ');
      }
    }
  }
  throw Error('Empty search');
}
const cases = [
  [64, 10],
  [2048, 100],
  [8192, 200],
];
const calmo = {
  pageid: 18527,
  revision: 420794,
  inputs: cases,
  expected: cases.map(longest),
  ...withSieve({
    name: `longest`,
    javascript: `function longest(limit, bound) {
  const values = new Array(bound).fill(0);
  let count = 1;
  values[0] = 2;
  const stop = Math.floor(bound / 2);
  for (let i = 1; i < stop; i++) {
    if (marked[i] === 0) {
      values[count] = 2 * i + 1;
      count += 1;
    }
  }
  let first = 0;
  let length = 1;
  for (let start = 0; start < count; start++) {
    let sum = 0;
    for (let j = start; j < count; j++) {
      sum += values[j];
      const pos = Math.floor(sum / 2);
      if (j + 1 - start > length && sum % 2 === 1 && marked[pos] === 0) {
        length = j + 1 - start;
        first = start;
      }
    }
  }
  let out = "";
  for (let t = first; t < first + length; t++) {
    if (t > first) {
      out += " ";
    }
    const term = values[t];
    out = \`\${out}\${term}\`;
  }
  return out;
}`,
    python: `def longest(limit, bound):
    values = [0] * (bound)
    count = 1
    values[0] = 2
    stop = bound // 2
    for i in range(1, stop):
        if marked[i] == 0:
            values[count] = 2 * i + 1
            count += 1
    first = 0
    length = 1
    for start in range(0, count):
        sum = 0
        for j in range(start, count):
            sum += values[j]
            pos = sum // 2
            if j + 1 - start > length and sum % 2 == 1 and marked[pos] == 0:
                length = j + 1 - start
                first = start
    out = ""
    for t in range(first, first + length):
        if t > first:
            out += " "
        term = values[t]
        out = f"{out}{term}"
    return out`,
    go: `func longest(limit int, bound int) string {
  values := make([]int, bound)
  count := 1
  values[0] = 2
  stop := bound / 2
  for i := 1; i < stop; i++ {
    if marked[i] == 0 {
      values[count] = 2 * i + 1
      count += 1
    }
  }
  first := 0
  length := 1
  for start := 0; start < count; start++ {
    sum := 0
    for j := start; j < count; j++ {
      sum += values[j]
      pos := sum / 2
      if j + 1 - start > length && sum % 2 == 1 && marked[pos] == 0 {
        length = j + 1 - start
        first = start
      }
    }
  }
  out := ""
  for t := first; t < first + length; t++ {
    if t > first {
      out += " "
    }
    term := values[t]
    out = fmt.Sprintf("%v%v", out, term)
  }
  return out
}`,
    rust: `fn longest(limit: i64, bound: i64) -> String {
  let mut values = vec![0; (bound) as usize];
  let mut count = 1;
  values[(0) as usize] = 2;
  let stop = bound / 2;
  for i in 1..stop {
    if marked[(i) as usize] == 0 {
      values[(count) as usize] = 2 * i + 1;
      count += 1;
    }
  }
  let mut first = 0;
  let mut length = 1;
  for start in 0..count {
    let mut sum = 0;
    for j in start..count {
      sum += values[(j) as usize];
      let pos = sum / 2;
      if j + 1 - start > length && sum % 2 == 1 && marked[(pos) as usize] == 0 {
        length = j + 1 - start;
        first = start;
      }
    }
  }
  let mut out = String::new();
  for t in first..first + length {
    if t > first {
      out.push_str(" ");
    }
    let term = values[(t) as usize];
    out = format!("{}{}", out, term);
  }
  return out;
}`,
  }),
};
export const primeWheels = [wheel, calmo];
