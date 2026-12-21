import { table, withSieve } from './odd-sieve.mjs';
// Sorted digits d_j (one-based) become a strictly increasing
// combination d_j + j - 1. Its rank is the sum of C(d_j+j-1,j).
// Offset by C(9+length,length-1) to separate different lengths.
// C(16,6)=8008 slots cover every multiset up to six digits.
function largest(limit) {
  const groups = new Map();
  for (const n of table(limit).primes) {
    const key = [...String(n)].sort().join('');
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(n);
  }
  const [best] = [...groups.values()].sort(
    (a, b) => b.length - a.length || a[0] - b[0]
  );
  return [best.length, best[0], best.at(-1)].join(' ');
}
const limits = [1000, 10000, 100000, 1000000];
const anaprimes = {
  pageid: 18410,
  revision: 420330,
  inputs: limits.map((n) => [n]),
  expected: limits.map(largest),
  ...withSieve({
    name: `largest`,
    javascript: `function largest(limit) {
  const choose = new Array(289).fill(0);
  for (let row = 0; row < 17; row++) {
    choose[17 * row] = 1;
    for (let col = 1; col < row + 1; col++) {
      const slot = 17 * row + col;
      choose[slot] = choose[slot - 17] + choose[slot - 18];
    }
  }
  const counts = new Array(8008).fill(0);
  const first = new Array(8008).fill(0);
  const digits = new Array(10).fill(0);
  let best = 0;
  let low = 0;
  let high = 0;
  for (let i = 0; i < half; i++) {
    if (i === 0 || marked[i] === 0) {
      let n = 2 * i + 1;
      if (i === 0) {
        n = 2;
      }
      let x = n;
      let length = 0;
      while (x > 0) {
        digits[x % 10] += 1;
        length += 1;
        x = Math.floor(x / 10);
      }
      let key = choose[(9 + length) * 17 + length - 1];
      let j = 0;
      for (let d = 0; d < 10; d++) {
        while (digits[d] > 0) {
          j += 1;
          key += choose[(d + j - 1) * 17 + j];
          digits[d] -= 1;
        }
      }
      counts[key] += 1;
      if (counts[key] === 1) {
        first[key] = n;
      }
      if (counts[key] > best || (counts[key] === best && first[key] < low)) {
        best = counts[key];
        low = first[key];
        high = n;
      }
    }
  }
  let out = "";
  out = \`\${out}\${best}\`;
  out += " ";
  out = \`\${out}\${low}\`;
  out += " ";
  out = \`\${out}\${high}\`;
  return out;
}`,
    python: `def largest(limit):
    choose = [0] * (289)
    for row in range(0, 17):
        choose[17 * row] = 1
        for col in range(1, row + 1):
            slot = 17 * row + col
            choose[slot] = choose[slot - 17] + choose[slot - 18]
    counts = [0] * (8008)
    first = [0] * (8008)
    digits = [0] * (10)
    best = 0
    low = 0
    high = 0
    for i in range(0, half):
        if i == 0 or marked[i] == 0:
            n = 2 * i + 1
            if i == 0:
                n = 2
            x = n
            length = 0
            while x > 0:
                digits[x % 10] += 1
                length += 1
                x = x // 10
            key = choose[(9 + length) * 17 + length - 1]
            j = 0
            for d in range(0, 10):
                while digits[d] > 0:
                    j += 1
                    key += choose[(d + j - 1) * 17 + j]
                    digits[d] -= 1
            counts[key] += 1
            if counts[key] == 1:
                first[key] = n
            if counts[key] > best or (counts[key] == best and first[key] < low):
                best = counts[key]
                low = first[key]
                high = n
    out = ""
    out = f"{out}{best}"
    out += " "
    out = f"{out}{low}"
    out += " "
    out = f"{out}{high}"
    return out`,
    go: `func largest(limit int) string {
  choose := make([]int, 289)
  for row := 0; row < 17; row++ {
    choose[17 * row] = 1
    for col := 1; col < row + 1; col++ {
      slot := 17 * row + col
      choose[slot] = choose[slot - 17] + choose[slot - 18]
    }
  }
  counts := make([]int, 8008)
  first := make([]int, 8008)
  digits := make([]int, 10)
  best := 0
  low := 0
  high := 0
  for i := 0; i < half; i++ {
    if i == 0 || marked[i] == 0 {
      n := 2 * i + 1
      if i == 0 {
        n = 2
      }
      x := n
      length := 0
      for x > 0 {
        digits[x % 10] += 1
        length += 1
        x = x / 10
      }
      key := choose[(9 + length) * 17 + length - 1]
      j := 0
      for d := 0; d < 10; d++ {
        for digits[d] > 0 {
          j += 1
          key += choose[(d + j - 1) * 17 + j]
          digits[d] -= 1
        }
      }
      counts[key] += 1
      if counts[key] == 1 {
        first[key] = n
      }
      if counts[key] > best || (counts[key] == best && first[key] < low) {
        best = counts[key]
        low = first[key]
        high = n
      }
    }
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, best)
  out += " "
  out = fmt.Sprintf("%v%v", out, low)
  out += " "
  out = fmt.Sprintf("%v%v", out, high)
  return out
}`,
    rust: `fn largest(limit: i64) -> String {
  let mut choose = vec![0; (289) as usize];
  for row in 0..17 {
    choose[(17 * row) as usize] = 1;
    for col in 1..row + 1 {
      let slot = 17 * row + col;
      choose[(slot) as usize] = choose[(slot - 17) as usize] + choose[(slot - 18) as usize];
    }
  }
  let mut counts = vec![0; (8008) as usize];
  let mut first = vec![0; (8008) as usize];
  let mut digits = vec![0; (10) as usize];
  let mut best = 0;
  let mut low = 0;
  let mut high = 0;
  for i in 0..half {
    if i == 0 || marked[(i) as usize] == 0 {
      let mut n = 2 * i + 1;
      if i == 0 {
        n = 2;
      }
      let mut x = n;
      let mut length = 0;
      while x > 0 {
        digits[(x % 10) as usize] += 1;
        length += 1;
        x = x / 10;
      }
      let mut key = choose[((9 + length) * 17 + length - 1) as usize];
      let mut j = 0;
      for d in 0..10 {
        while digits[(d) as usize] > 0 {
          j += 1;
          key += choose[((d + j - 1) * 17 + j) as usize];
          digits[(d) as usize] -= 1;
        }
      }
      counts[(key) as usize] += 1;
      if counts[(key) as usize] == 1 {
        first[(key) as usize] = n;
      }
      if counts[(key) as usize] > best || (counts[(key) as usize] == best && first[(key) as usize] < low) {
        best = counts[(key) as usize];
        low = first[(key) as usize];
        high = n;
      }
    }
  }
  let mut out = String::new();
  out = format!("{}{}", out, best);
  out.push_str(" ");
  out = format!("{}{}", out, low);
  out.push_str(" ");
  out = format!("{}{}", out, high);
  return out;
}`,
  }),
};
export const primeAnagrams = [anaprimes];
