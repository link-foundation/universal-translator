// Keep only the first three quarters of the terms. In the last block,
// each pair of recurrence indices lies inside that prefix. Assert this
// for every term against the complete independent reference array.
// The programs compare rational numbers by cross multiplication.
// Check the completed sequence in reverse, taking the earliest index
// on ties, and locate the last ratio at least 0.55 independently.
function ratios([limit]) {
  const values = new Int32Array(limit);
  values[0] = 1;
  values[1] = 1;
  for (let i = 2; i < limit; i++) {
    const step = values[i - 1];
    if (Math.max(step, i + 1 - step) > Math.floor((3 * limit) / 4)) {
      throw new Error('Prefix too small');
    }
    values[i] = values[step - 1] + values[i - step];
  }
  const lines = [];
  for (let end = limit; end >= 4; end /= 2) {
    let best = end;
    for (let i = end - 1; i >= end / 2; i--) {
      if (values[i - 1] / i >= values[best - 1] / best) {
        best = i;
      }
    }
    lines.unshift(`${values[best - 1]}/${best}`);
  }
  const last = values.findLastIndex((x, i) => x / (i + 1) >= 0.55) + 1;
  return [...lines, last].join('\n');
}
const inputs = [[16], [1048576]];
const ratio = {
  pageid: 3967,
  revision: 417369,
  name: 'ratios',
  inputs,
  expected: inputs.map(ratios),
  javascript: `function ratios(limit) {
  const kept = Math.floor(limit * 3 / 4);
  const a = new Array(kept + 1).fill(0);
  a[1] = 1;
  a[2] = 1;
  let last = 1;
  let start = 2;
  let out = "";
  while (start < limit) {
    let best = start;
    let value = a[start];
    let previous = value;
    for (let n = start + 1; n < 2 * start + 1; n++) {
      previous = a[previous] + a[n - previous];
      if (n <= kept) a[n] = previous;
      if (previous * best > value * n) {
        best = n;
        value = previous;
      }
      if (20 * previous >= 11 * n) last = n;
    }
    out = \`\${out}\${value}/\${best}\\n\`;
    start *= 2;
  }
  return \`\${out}\${last}\`;
}`,
  python: `def ratios(limit):
    kept = limit * 3 // 4
    a = [0] * (kept + 1)
    a[1] = 1
    a[2] = 1
    last = 1
    start = 2
    out = ""
    while start < limit:
        best = start
        value = a[start]
        previous = value
        for n in range(start + 1, 2 * start + 1):
            previous = a[previous] + a[n - previous]
            if n <= kept:
                a[n] = previous
            if previous * best > value * n:
                best = n
                value = previous
            if 20 * previous >= 11 * n:
                last = n
        out = f"{out}{value}/{best}\\n"
        start *= 2
    return f"{out}{last}"`,
  go: `func ratios(limit int) string {
  kept := limit * 3 / 4
  a := make([]int, kept + 1)
  a[1] = 1
  a[2] = 1
  last := 1
  start := 2
  out := ""
  for start < limit {
    best := start
    value := a[start]
    previous := value
    for n := start + 1; n < 2 * start + 1; n++ {
      previous = a[previous] + a[n - previous]
      if n <= kept { a[n] = previous }
      if previous * best > value * n {
        best = n
        value = previous
      }
      if 20 * previous >= 11 * n { last = n }
    }
    out = fmt.Sprintf("%v%v/%v\\n", out, value, best)
    start *= 2
  }
  return fmt.Sprintf("%v%v", out, last)
}`,
  rust: `fn ratios(limit: i64) -> String {
  let kept = limit * 3 / 4;
  let mut a = vec![0; (kept + 1) as usize];
  a[1] = 1;
  a[2] = 1;
  let mut last = 1;
  let mut start = 2;
  let mut out = String::new();
  while start < limit {
    let mut best = start;
    let mut value = a[start as usize];
    let mut previous = value;
    for n in start + 1..2 * start + 1 {
      previous = a[previous as usize] + a[(n - previous) as usize];
      if n <= kept { a[n as usize] = previous; }
      if previous * best > value * n {
        best = n;
        value = previous;
      }
      if 20 * previous >= 11 * n { last = n; }
    }
    out = format!("{}{}/{}\\n", out, value, best);
    start *= 2;
  }
  format!("{}{}", out, last)
}`,
};
export const conwayRatios = [ratio];
