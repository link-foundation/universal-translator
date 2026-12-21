import { withText } from './strings.mjs';
const sets = [
  ['aAAbbbb', 'aA'],
  ['aaa', 'A'],
  ['bbaabb', 'b'],
  ['ABCdef', 'eCA'],
  ['', 'x'],
  ['a', ''],
  ['abc', 'abc'],
];
const jewels = withText({
  pageid: 11937,
  revision: 419626,
  name: 'jewels',
  inputs: sets,
  expected: sets.map(([s, j]) => [...s].filter((ch) => j.includes(ch)).length),
  javascript: `function jewels(stones, gems) {
  let total = 0;
  const n = ut_scalar_length(gems);
  for (let i = 0; i < ut_scalar_length(stones); i++) {
    const stone = ut_scalar_at(stones, i);
    let j = 0;
    while (j < n && stone !== ut_scalar_at(gems, j)) {
      j++;
    }
    if (j < n) {
      total++;
    }
  }
  return total;
}`,
  python: `def jewels(stones, gems):
    count = 0
    for i in range(ut_scalar_length(gems)):
        gem = ut_scalar_at(gems, i)
        for j in range(ut_scalar_length(stones)):
            if ut_scalar_at(stones, j) == gem:
                count += 1
    return count`,
  go: `func jewels(stones string, gems string) int {
    result := 0
    for i := 0; i < ut_scalar_length(stones); i++ {
        c := ut_scalar_at(stones, i)
        for j := 0; j < ut_scalar_length(gems); j++ {
            if ut_scalar_at(gems, j) == c {
                result++
            }
        }
    }
    return result
}`,
  rust: `fn jewels(stones: &str, gems: &str) -> i64 {
    let n = ut_scalar_length(stones);
    let m = ut_scalar_length(gems);
    let mut total = 0;
    for i in 0..n {
        let c = ut_scalar_at(stones, i);
        let mut j = m;
        while j > 0 && ut_scalar_at(gems, j - 1) != c {
            j -= 1;
        }
        if j != 0 {
            total += 1;
        }
    }
    return total;
}`,
});

// Only the small independent oracle re-sums slices. The four programs
// scan twice and keep running totals, with no quadratic summation.
const lists = [
  [-7, 1, 5, 2, -4, 3, 0],
  [],
  [9],
  [1, 2, 3],
  [0, 0, 0],
  [1, 0, 1],
  [9, 0],
  [0, 1],
  Array.from({ length: 101 }, (_, i) => (i % 5) - 2),
];
const sum = (items) => items.reduce((x, y) => x + y, 0);
const equilibrium = {
  pageid: 5859,
  revision: 417272,
  name: 'equilibrium',
  inputs: lists.map((v) => [v]),
  expected: lists.map((v) =>
    v
      .flatMap((_, i) =>
        sum(v.slice(0, i)) === sum(v.slice(i + 1)) ? [i] : []
      )
      .join(' ')
  ),
  javascript: `function equilibrium(a) {
  let right = 0;
  for (let j = 0; j < a.length; j++) {
    right += a[j];
  }
  let left = 0;
  let output = "";
  for (let i = 0; i < a.length; i++) {
    right -= a[i];
    if (left === right) {
      if (output !== "") {
        output += " ";
      }
      output = \`\${output}\${i}\`;
    }
    left += a[i];
  }
  return output;
}`,
  python: `def equilibrium(values):
    total = 0
    for j in range(len(values)):
        total += values[j]
    prefix = 0
    out = ""
    for i in range(len(values)):
        if prefix == total - prefix - values[i]:
            if out != "":
                out += " "
            out = f"{out}{i}"
        prefix += values[i]
    return out`,
  go: `func equilibrium(values []int) string {
    balance := 0
    for k := 0; k < len(values); k++ {
        balance += values[k]
    }
    result := ""
    for i := 0; i < len(values); i++ {
        balance -= values[i]
        if balance == 0 {
            if result != "" {
                result += " "
            }
            result = fmt.Sprintf("%v%v", result, i)
        }
        balance -= values[i]
    }
    return result
}`,
  rust: `fn equilibrium(values: Vec<i64>) -> String {
    let n = values.len() as i64;
    let mut remaining = 0;
    for k in 0..n {
        remaining += values[k as usize];
    }
    let mut before = 0;
    let mut result = String::new();
    let mut found = 0;
    for i in 0..n {
        let v = values[i as usize];
        if before == remaining - v {
            if found > 0 {
                result.push_str(" ");
            }
            result = format!("{}{}", result, i);
            found += 1;
        }
        before += v;
        remaining -= v;
    }
    return result;
}`,
};

// Store each (length, original index) pair in parallel arrays. The
// undecoration step follows the sorted indices back to the original words.
const inputs = [
  ['Rosetta', 'Code', 'is', 'a', 'programming', 'chrestomathy', 'site'],
  ['ab', 'cd', 'e', 'f', 'ab'],
  ['☃', '🐈', 'a🌕', 'β'],
  [],
  ['x'],
];
const decorate = withText({
  pageid: 18956,
  revision: 418447,
  name: 'decorate',
  textLists: true,
  inputs: inputs.map((a) => [a]),
  expected: inputs.map((a) =>
    [...a].sort((x, y) => [...x].length - [...y].length).join(' ')
  ),
  javascript: `function decorate(words) {
  const n = words.length;
  const keys = new Array(n).fill(0);
  const index = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    keys[i] = ut_scalar_length(words[i]);
    index[i] = i;
  }
  for (let j = 1; j < n; j++) {
    let pos = j;
    while (pos > 0 && keys[index[pos - 1]] > keys[j]) {
      index[pos] = index[pos - 1];
      pos--;
    }
    index[pos] = j;
  }
  let out = "";
  for (let k = 0; k < n; k++) {
    if (k > 0) {
      out += " ";
    }
    out += words[index[k]];
  }
  return out;
}`,
  python: `def decorate(words):
    n = len(words)
    lengths = [0] * n
    order = [0] * n
    for i in range(n):
        lengths[i] = ut_scalar_length(words[i])
        order[i] = i
    for j in range(n):
        p = n - 1
        while p > j:
            if lengths[order[p]] < lengths[order[p - 1]]:
                old = order[p]
                order[p] = order[p - 1]
                order[p - 1] = old
            p -= 1
    result = ""
    for k in range(n):
        if k != 0:
            result += " "
        result += words[order[k]]
    return result`,
  go: `func decorate(words []string) string {
    n := len(words)
    keys := make([]int, n)
    index := make([]int, n)
    for i := 0; i < n; i++ {
        keys[i] = ut_scalar_length(words[i])
        index[i] = i
    }
    for end := n - 1; end > 0; end-- {
        for j := 0; j < end; j++ {
            if keys[index[j]] > keys[index[j + 1]] {
                prev := index[j]
                index[j] = index[j + 1]
                index[j + 1] = prev
            }
        }
    }
    line := ""
    for k := 0; k < n; k++ {
        if k > 0 {
            line += " "
        }
        line += words[index[k]]
    }
    return line
}`,
  rust: `fn decorate(words: Vec<String>) -> String {
    let n = words.len() as i64;
    let mut keys = vec![0; n as usize];
    let mut order = vec![0; n as usize];
    for i in 0..n {
        order[i as usize] = i;
        keys[i as usize] = ut_scalar_length(&words[i as usize]);
    }
    for j in 1..n {
        let key = keys[j as usize];
        let mut p = j;
        while p > 0 && keys[(p - 1) as usize] > key {
            keys[p as usize] = keys[(p - 1) as usize];
            order[p as usize] = order[(p - 1) as usize];
            p -= 1;
        }
        order[p as usize] = j;
        keys[p as usize] = key;
    }
    let mut output = String::new();
    for k in 0..n {
        if k > 0 {
            output.push_str(" ");
        }
        let idx = order[k as usize];
        output.push_str(&words[idx as usize]);
    }
    return output;
}`,
});
export const orderedItems = [jewels, equilibrium, decorate];
