// Verify the lookup table against an explicit backwards search.
const van = [0];
while (van.length < 1000) {
  const previous = van.lastIndexOf(van.at(-1), van.length - 2);
  van.push(van.length === 1 || previous === -1 ? 0 : van.length - 1 - previous);
}
const positions = Array.from({ length: 10 }, (_, i) => i + 1);
const vanInputs = positions.concat(positions.map((i) => 990 + i));
const vanEck = {
  pageid: 12412,
  revision: 419653,
  name: 'van_eck',
  inputs: vanInputs.map((n) => [n]),
  expected: vanInputs.map((n) => van[n - 1]),
  javascript: `function van_eck(n) {
  const last = new Array(n).fill(0);
  let term = 0;
  for (let i = 1; i < n; i++) {
    const prior = last[term];
    last[term] = i;
    if (prior === 0) {
      term = 0;
    } else {
      term = i - prior;
    }
  }
  return term;
}`,
  python: `def van_eck(n):
    seen = [0] * n
    value = 0
    for step in range(1, n):
        gap = 0
        if seen[value] > 0:
            gap = step - seen[value]
        seen[value] = step
        value = gap
    return value`,
  go: `func van_eck(n int) int {
    last := make([]int, n)
    term := 0
    for pos := 1; pos < n; pos++ {
        old := last[term]
        last[term] = pos
        term = 0
        if old > 0 {
            term = pos - old
        }
    }
    return term
}`,
  rust: `fn van_eck(n: i64) -> i64 {
    let mut positions = vec![0; n as usize];
    let mut current = 0;
    for i in 1..n {
        let mut next = 0;
        if positions[current as usize] != 0 {
            next = i - positions[current as usize];
        }
        positions[current as usize] = i;
        current = next;
    }
    return current;
}`,
};

// For the oracle take the closure below a growing cutoff. Once it
// contains enough terms, no later expansion can alter their ordering.
function closure(count) {
  const values = new Set();
  for (let bound = 1; ; bound *= 2) {
    values.clear();
    const visit = (x) => {
      if (x > bound || values.has(x)) {
        return;
      }
      values.add(x);
      visit(2 * x + 1);
      visit(3 * x + 1);
    };
    visit(1);
    if (values.size >= count) {
      return [...values].sort((a, b) => a - b);
    }
  }
}
const ordered = closure(10000);
const terms = Array.from({ length: 100 }, (_, i) => i + 1).concat(1000, 10000);
const klarner = {
  pageid: 14395,
  revision: 418660,
  name: 'klarner',
  inputs: terms.map((i) => [i]),
  expected: terms.map((i) => ordered[i - 1]),
  javascript: `function klarner(n) {
  const values = new Array(n).fill(0);
  values[0] = 1;
  let left = 0;
  let right = 0;
  for (let k = 1; k < n; k++) {
    const a = 2 * values[left] + 1;
    const b = 3 * values[right] + 1;
    if (a <= b) {
      values[k] = a;
      left++;
    }
    if (b <= a) {
      values[k] = b;
      right++;
    }
  }
  return values[n - 1];
}`,
  python: `def klarner(n):
    seq = [1] * n
    i = 0
    j = 0
    for pos in range(1, n):
        low = 2 * seq[i] + 1
        high = 3 * seq[j] + 1
        if low < high:
            seq[pos] = low
            i += 1
        else:
            seq[pos] = high
            j += 1
            if low == high:
                i += 1
    return seq[n - 1]`,
  go: `func klarner(n int) int {
    list := make([]int, n)
    list[0] = 1
    twice := 0
    thrice := 0
    for k := 1; k < n; k++ {
        x := list[twice] * 2
        y := list[thrice] * 3
        list[k] = x + 1
        if x <= y {
            twice++
        }
        if y <= x {
            list[k] = y + 1
            thrice++
        }
    }
    return list[n - 1]
}`,
  rust: `fn klarner(n: i64) -> i64 {
    let mut seq = vec![0; n as usize];
    seq[0] = 1;
    let mut x = 0;
    let mut y = 0;
    for k in 1..n {
        let a = 2 * seq[x as usize] + 1;
        let b = 3 * seq[y as usize] + 1;
        if a < b {
            seq[k as usize] = a;
        } else {
            seq[k as usize] = b;
        }
        if seq[k as usize] == a {
            x += 1;
        }
        if seq[k as usize] == b {
            y += 1;
        }
    }
    return seq[(n - 1) as usize];
}`,
};

// In duplicate mode report the first repeated number within n steps.
// The sum of the step sizes bounds every term by n(n+1)/2.
const recInputs = Array.from({ length: 15 }, (_, i) => [i, 0]).concat([
  [100, 1],
  [10, 1],
]);
function reference(n, duplicate) {
  const terms = [0];
  for (let i = 1; i <= n; i++) {
    const lower = terms.at(-1) - i;
    const next = lower > 0 && !terms.includes(lower) ? lower : terms.at(-1) + i;
    if (duplicate && terms.includes(next)) {
      return next;
    }
    terms.push(next);
  }
  return duplicate ? -1 : terms[n];
}
const recaman = {
  pageid: 12037,
  revision: 419364,
  name: 'recaman',
  inputs: recInputs,
  expected: recInputs.map(([n, d]) => reference(n, d)),
  javascript: `function recaman(n, duplicate) {
  const count = 1 + Math.floor(n * (n + 1) / 2);
  const seen = new Array(count).fill(0);
  let current = 0;
  seen[0] = 1;
  for (let k = 1; k <= n; k++) {
    if (current > k && seen[current - k] === 0) {
      current -= k;
    } else {
      current += k;
    }
    if (duplicate === 1 && seen[current] === 1) {
      return current;
    }
    seen[current] = 1;
  }
  if (duplicate === 1) {
    return -1;
  }
  return current;
}`,
  python: `def recaman(n, duplicate):
    used = [0] * (1 + n * (n + 1) // 2)
    used[0] = 1
    value = 0
    for step in range(1, n + 1):
        next_value = value - step
        if next_value <= 0 or used[next_value] == 1:
            next_value = value + step
            if duplicate == 1 and used[next_value] == 1:
                return next_value
        used[next_value] = 1
        value = next_value
    if duplicate == 1:
        return -1
    return value`,
  go: `func recaman(n int, duplicate int) int {
    used := make([]int, 1 + n * (n + 1) / 2)
    value := 0
    for i := 1; i <= n; i++ {
        used[value] = 1
        if value > i && used[value - i] == 0 {
            value -= i
        } else {
            value += i
            if duplicate != 0 && used[value] != 0 {
                return value
            }
        }
    }
    if duplicate != 0 {
        return -1
    }
    return value
}`,
  rust: `fn recaman(n: i64, duplicate: i64) -> i64 {
    let count = 1 + n * (n + 1) / 2;
    let mut seen = vec![0; count as usize];
    let mut term = 0;
    for step in 1..n + 1 {
        seen[term as usize] = 1;
        let lower = term - step;
        if lower <= 0 || seen[lower as usize] != 0 {
            term += step;
        } else {
            term = lower;
        }
        if duplicate == 1 && seen[term as usize] == 1 {
            return term;
        }
    }
    if duplicate == 1 {
        return -1;
    }
    return term;
}`,
};
export const sequenceWindows = [vanEck, klarner, recaman];
