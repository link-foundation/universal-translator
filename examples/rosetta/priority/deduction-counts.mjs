// Keep the full set of possible worlds in the oracle. The programs only
// track how many possibilities remain at each sum and product.
function dialogue([n]) {
  let worlds = [];
  for (let x = 2; x < n; x++) {
    for (let y = x + 1; x + y <= n; y++) {
      worlds.push({ x, y, s: x + y, p: x * y });
    }
  }
  const unique = (key) => {
    const seen = new Set(),
      duplicates = new Set();
    for (const w of worlds) {
      if (seen.has(w[key])) {
        duplicates.add(w[key]);
      }
      seen.add(w[key]);
    }
    return worlds.filter((w) => !duplicates.has(w[key]));
  };
  const exposed = new Set(unique('p').map((w) => w.s));
  worlds = worlds.filter((w) => !exposed.has(w.s));
  worlds = unique('p');
  worlds = unique('s');
  return worlds.map((w) => [w.x, w.y].join(' ')).join('\n');
}
const limits = [[100], [20], [70]];
const sumPuzzle = {
  pageid: 10589,
  revision: 417659,
  name: 'deduce',
  inputs: limits,
  expected: limits.map(dialogue),
  javascript: `function deduce(n) {
  const product = new Array(n * n).fill(0);
  const known = new Array(n + 1).fill(0);
  const left = new Array(n * n).fill(0);
  const sums = new Array(n + 1).fill(0);
  let out = "";
  for (let stage = 0; stage < 5; stage++) {
    for (let x = 2; x < n; x++) {
      for (let y = x + 1; y < n - x + 1; y++) {
        const s = x + y;
        const p = x * y;
        if (stage === 0) product[p]++;
        if (stage === 1 && product[p] === 1) known[s] = 1;
        if (stage === 2 && known[s] === 0) left[p]++;
        if (stage === 3 && known[s] === 0 && left[p] === 1) sums[s]++;
        if (stage === 4 && sums[s] === 1 && left[p] === 1) {
          if (out !== "") out += "\\n";
          out = \`\${out}\${x} \${y}\`;
        }
      }
    }
  }
  return out;
}`,
  python: `def deduce(n):
    product = [0] * (n * n)
    known = [0] * (n + 1)
    left = [0] * (n * n)
    sums = [0] * (n + 1)
    out = ""
    for stage in range(5):
        for x in range(2, n):
            for y in range(x + 1, n - x + 1):
                s = x + y
                p = x * y
                if stage == 0:
                    product[p] += 1
                if stage == 1 and product[p] == 1:
                    known[s] = 1
                if stage == 2 and known[s] == 0:
                    left[p] += 1
                if stage == 3 and known[s] == 0 and left[p] == 1:
                    sums[s] += 1
                if stage == 4 and sums[s] == 1 and left[p] == 1:
                    if out != "":
                        out += "\\n"
                    out = f"{out}{x} {y}"
    return out`,
  go: `func deduce(n int) string {
  product := make([]int, n * n)
  known := make([]int, n + 1)
  left := make([]int, n * n)
  sums := make([]int, n + 1)
  out := ""
  for stage := 0; stage < 5; stage++ {
    for x := 2; x < n; x++ {
      for y := x + 1; y < n - x + 1; y++ {
        s := x + y
        p := x * y
        if stage == 0 { product[p]++ }
        if stage == 1 && product[p] == 1 { known[s] = 1 }
        if stage == 2 && known[s] == 0 { left[p]++ }
        if stage == 3 && known[s] == 0 && left[p] == 1 { sums[s]++ }
        if stage == 4 && sums[s] == 1 && left[p] == 1 {
          if out != "" { out += "\\n" }
          out = fmt.Sprintf("%v%v %v", out, x, y)
        }
      }
    }
  }
  return out
}`,
  rust: `fn deduce(n: i64) -> String {
  let mut product = vec![0; (n * n) as usize];
  let mut known = vec![0; (n + 1) as usize];
  let mut left = vec![0; (n * n) as usize];
  let mut sums = vec![0; (n + 1) as usize];
  let mut out = String::new();
  for stage in 0..5 {
    for x in 2..n {
      for y in x + 1..n - x + 1 {
        let s = x + y;
        let p = x * y;
        if stage == 0 { product[p as usize] += 1; }
        if stage == 1 && product[p as usize] == 1 { known[s as usize] = 1; }
        if stage == 2 && known[s as usize] == 0 { left[p as usize] += 1; }
        if stage == 3 && known[s as usize] == 0 && left[p as usize] == 1 { sums[s as usize] += 1; }
        if stage == 4 && sums[s as usize] == 1 && left[p as usize] == 1 {
          if out != "" { out.push_str("\\n"); }
          out = format!("{}{} {}", out, x, y);
        }
      }
    }
  }
  out
}`,
};
// Equal group sizes across assignments imply the signed difference
// increases strictly with the first group's sum. Count these sums by DP.
const groups = [
  [
    [
      85, 88, 75, 66, 25, 29, 83, 39, 97, 68, 41, 10, 49, 16, 65, 32, 92, 28,
      98,
    ],
    9,
  ],
  [[1, 2, 3, 4], 2],
  [[3, 3, 3], 1],
];
function percentages([values, n]) {
  const sums = Array.from({ length: n + 1 }, () => new Map());
  sums[0].set(0, 1);
  for (const x of values) {
    for (let i = n; i > 0; i--) {
      for (const [v, count] of sums[i - 1]) {
        sums[i].set(v + x, (sums[i].get(v + x) ?? 0) + count);
      }
    }
  }
  const threshold = values.slice(0, n).reduce((a, b) => a + b);
  let lower = 0,
    higher = 0;
  for (const [v, count] of sums[n]) {
    if (v <= threshold) {
      lower += count;
    } else {
      higher += count;
    }
  }
  return [lower, higher].map((k) => `${100 * k}/${lower + higher}%`).join(' ');
}
// Enumerate the combinations of indices, comparing differences in
// means over their common denominator n*m. Report exact percentages.
const permutation = {
  pageid: 6651,
  revision: 416783,
  name: 'compare',
  inputs: groups,
  expected: groups.map(percentages),
  javascript: `function compare(values, n) {
  const size = values.length;
  const m = size - n;
  const index = new Array(n).fill(0);
  let total = 0;
  let observed = 0;
  for (let i = 0; i < size; i++) {
    total += values[i];
    if (i < n) {
      index[i] = i;
      observed += values[i] * m;
    } else observed -= values[i] * n;
  }
  let lower = 0;
  let higher = 0;
  let pos = 0;
  while (pos >= 0) {
    let group = 0;
    for (let j = 0; j < n; j++) group += values[index[j]];
    const diff = group * m - (total - group) * n;
    if (diff <= observed) lower++;
    else higher++;
    pos = n - 1;
    while (pos >= 0 && index[pos] === pos + m) pos--;
    if (pos >= 0) {
      index[pos]++;
      for (let k = pos + 1; k < n; k++) index[k] = index[k - 1] + 1;
    }
  }
  const count = lower + higher;
  const a = lower * 100;
  const b = higher * 100;
  return \`\${a}/\${count}% \${b}/\${count}%\`;
}`,
  python: `def compare(values, n):
    size = len(values)
    m = size - n
    index = [0] * n
    total = 0
    observed = 0
    for i in range(size):
        total += values[i]
        if i < n:
            index[i] = i
            observed += values[i] * m
        else:
            observed -= values[i] * n
    lower = 0
    higher = 0
    pos = 0
    while pos >= 0:
        group = 0
        for j in range(n):
            group += values[index[j]]
        diff = group * m - (total - group) * n
        if diff <= observed:
            lower += 1
        else:
            higher += 1
        pos = n - 1
        while pos >= 0 and index[pos] == pos + m:
            pos -= 1
        if pos >= 0:
            index[pos] += 1
            for k in range(pos + 1, n):
                index[k] = index[k - 1] + 1
    count = lower + higher
    a = lower * 100
    b = higher * 100
    return f"{a}/{count}% {b}/{count}%"`,
  go: `func compare(values []int, n int) string {
  size := len(values)
  m := size - n
  index := make([]int, n)
  total := 0
  observed := 0
  for i := 0; i < size; i++ {
    total += values[i]
    if i < n {
      index[i] = i
      observed += values[i] * m
    } else { observed -= values[i] * n }
  }
  lower := 0
  higher := 0
  pos := 0
  for pos >= 0 {
    group := 0
    for j := 0; j < n; j++ { group += values[index[j]] }
    diff := group * m - (total - group) * n
    if diff <= observed { lower++ } else { higher++ }
    pos = n - 1
    for pos >= 0 && index[pos] == pos + m { pos-- }
    if pos >= 0 {
      index[pos]++
      for k := pos + 1; k < n; k++ { index[k] = index[k - 1] + 1 }
    }
  }
  count := lower + higher
  a := lower * 100
  b := higher * 100
  return fmt.Sprintf("%v/%v%% %v/%v%%", a, count, b, count)
}`,
  rust: `fn compare(values: Vec<i64>, n: i64) -> String {
  let size = values.len() as i64;
  let m = size - n;
  let mut index = vec![0; n as usize];
  let mut total = 0;
  let mut observed = 0;
  for i in 0..size {
    total += values[i as usize];
    if i < n {
      index[i as usize] = i;
      observed += values[i as usize] * m;
    } else { observed -= values[i as usize] * n; }
  }
  let mut lower = 0;
  let mut higher = 0;
  let mut pos = 0;
  while pos >= 0 {
    let mut group = 0;
    for j in 0..n { group += values[index[j as usize] as usize]; }
    let diff = group * m - (total - group) * n;
    if diff <= observed { lower += 1; } else { higher += 1; }
    pos = n - 1;
    while pos >= 0 && index[pos as usize] == pos + m { pos -= 1; }
    if pos >= 0 {
      index[pos as usize] += 1;
      for k in pos + 1..n { index[k as usize] = index[(k - 1) as usize] + 1; }
    }
  }
  let count = lower + higher;
  let a = lower * 100;
  let b = higher * 100;
  format!("{}/{}% {}/{}%", a, count, b, count)
}`,
};
export const deductionCounts = [sumPuzzle, permutation];
