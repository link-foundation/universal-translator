// Use the full 31-bit fraction when testing acceptance. Scale bars by
// 50 samples and include the exact counts so rounding is observable.
const samples = [
  [11, 32],
  [20, 2345],
];
function histogramOf([n, seed]) {
  const draw = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const bins = Array(n).fill(0);
  for (let i = 0; i < 10000; i++) {
    let x;
    do {
      x = draw();
    } while (draw() >= 2 * Math.abs(x - 0.5));
    bins[Math.floor(x * n)]++;
  }
  return bins.map((c) => `${c} ${'#'.repeat(Math.floor(c / 50))}`).join('\n');
}
const histogram = {
  pageid: 13455,
  revision: 417463,
  name: 'histogram',
  inputs: samples,
  expected: samples.map(histogramOf),
  javascript: `function histogram(n, seed) {
  const bins = new Array(n).fill(0);
  let count = 0;
  while (count < 10000) {
    const x = seed * 48271 % 2147483647;
    seed = x * 48271 % 2147483647;
    let limit = 2 * x - 2147483647;
    if (limit < 0) limit = -limit;
    if (seed < limit) {
      const bin = Math.floor(x * n / 2147483647);
      bins[bin]++;
      count++;
    }
  }
  let out = "";
  for (let i = 0; i < n; i++) {
    if (i > 0) out += "\\n";
    const size = bins[i];
    out = \`\${out}\${size} \`;
    for (let j = 0; j < Math.floor(size / 50); j++) out += "#";
  }
  return out;
}`,
  python: `def histogram(n, seed):
    bins = [0] * n
    count = 0
    while count < 10000:
        x = seed * 48271 % 2147483647
        seed = x * 48271 % 2147483647
        limit = 2 * x - 2147483647
        if limit < 0:
            limit = -limit
        if seed < limit:
            bins[x * n // 2147483647] += 1
            count += 1
    out = ""
    for i in range(n):
        if i > 0:
            out += "\\n"
        size = bins[i]
        out = f"{out}{size} "
        for j in range(size // 50):
            out += "#"
    return out`,
  go: `func histogram(n int, seed int) string {
  bins := make([]int, n)
  count := 0
  for count < 10000 {
    x := seed * 48271 % 2147483647
    seed = x * 48271 % 2147483647
    limit := 2 * x - 2147483647
    if limit < 0 { limit = -limit }
    if seed < limit {
      bins[x * n / 2147483647]++
      count++
    }
  }
  out := ""
  for i := 0; i < n; i++ {
    if i > 0 { out += "\\n" }
    size := bins[i]
    out = fmt.Sprintf("%v%v ", out, size)
    for j := 0; j < size / 50; j++ { out += "#" }
  }
  return out
}`,
  rust: `fn histogram(n: i64, mut seed: i64) -> String {
  let mut bins = vec![0; n as usize];
  let mut count = 0;
  while count < 10000 {
    let x = seed * 48271 % 2147483647;
    seed = x * 48271 % 2147483647;
    let mut limit = 2 * x - 2147483647;
    if limit < 0 { limit = -limit; }
    if seed < limit {
      bins[(x * n / 2147483647) as usize] += 1;
      count += 1;
    }
  }
  let mut out = String::new();
  for i in 0..n {
    if i > 0 { out.push_str("\\n"); }
    let size = bins[i as usize];
    out = format!("{}{} ", out, size);
    for _j in 0..size / 50 { out.push_str("#"); }
  }
  out
}`,
};

// Lazily assign images while walking the random function from 1. Its
// expected number of distinct vertices is the sum of survival chances.
// The programs use the equivalent backward recurrence with guard digits.
const sizes = Array.from({ length: 20 }, (_, i) => [i + 1, 19 + i]);
function estimate([n, seed]) {
  let count = 0;
  for (let i = 0; i < 10000; i++) {
    const seen = new Set();
    let x = 1;
    while (!seen.has(x)) {
      seen.add(x);
      seed = (seed * 48271) % 2147483647;
      x = 1 + (seed % n);
    }
    count += seen.size;
  }
  let mean = 1,
    chance = 1;
  for (let k = 1; k < n; k++) {
    chance *= (n - k) / n;
    mean += chance;
  }
  return [n, `${count}/10000`, `${Math.round(mean * 10000)}/10000`].join(' ');
}
const loops = {
  pageid: 9167,
  revision: 420561,
  name: 'average',
  inputs: sizes,
  expected: sizes.map(estimate),
  javascript: `function average(n, seed) {
  const seen = new Array(n + 1).fill(0);
  let count = 0;
  for (let trial = 1; trial < 10001; trial++) {
    let v = 1;
    while (seen[v] !== trial) {
      seen[v] = trial;
      count++;
      seed = seed * 48271 % 2147483647;
      v = 1 + seed % n;
    }
  }
  let mean = 10000000000;
  for (let k = 1; k < n; k++) mean = 10000000000 + Math.floor(k * mean / n);
  const approx = Math.floor((mean + 500000) / 1000000);
  return \`\${n} \${count}/10000 \${approx}/10000\`;
}`,
  python: `def average(n, seed):
    seen = [0] * (n + 1)
    count = 0
    for trial in range(1, 10001):
        v = 1
        while seen[v] != trial:
            seen[v] = trial
            count += 1
            seed = seed * 48271 % 2147483647
            v = 1 + seed % n
    mean = 10000000000
    for k in range(1, n):
        mean = 10000000000 + k * mean // n
    approx = (mean + 500000) // 1000000
    return f"{n} {count}/10000 {approx}/10000"`,
  go: `func average(n int, seed int) string {
  seen := make([]int, n + 1)
  count := 0
  for trial := 1; trial < 10001; trial++ {
    v := 1
    for seen[v] != trial {
      seen[v] = trial
      count++
      seed = seed * 48271 % 2147483647
      v = 1 + seed % n
    }
  }
  mean := 10000000000
  for k := 1; k < n; k++ { mean = 10000000000 + k * mean / n }
  approx := (mean + 500000) / 1000000
  return fmt.Sprintf("%v %v/10000 %v/10000", n, count, approx)
}`,
  rust: `fn average(n: i64, mut seed: i64) -> String {
  let mut seen = vec![0; (n + 1) as usize];
  let mut count = 0;
  for trial in 1..10001 {
    let mut v = 1;
    while seen[v as usize] != trial {
      seen[v as usize] = trial;
      count += 1;
      seed = seed * 48271 % 2147483647;
      v = 1 + seed % n;
    }
  }
  let mut mean = 10000000000;
  for k in 1..n { mean = 10000000000 + k * mean / n; }
  let approx = (mean + 500000) / 1000000;
  format!("{} {}/10000 {}/10000", n, count, approx)
}`,
};
export const samplingLaws = [histogram, loops];
