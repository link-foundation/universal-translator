// Unsigned S1, S2, Lah, and Bell. Check the in-place decimal recurrence
// using independent BigInt formulae. Count cycles containing the first
// element for S1 and use inclusion-exclusion over labelled boxes for S2.
const factorial = [1n];
for (let i = 1; i <= 100; i++) {
  factorial.push(factorial.at(-1) * BigInt(i));
}
function choose(n, k) {
  return factorial[n] / factorial[k] / factorial[n - k];
}
const cycles = [[1n]];
for (let n = 1; n <= 100; n++) {
  cycles[n] = [0n];
  for (let k = 1; k <= n; k++) {
    let count = 0n;
    for (let rest = k - 1; rest < n; rest++) {
      count += (factorial[n - 1] / factorial[rest]) * cycles[rest][k - 1];
    }
    cycles[n].push(count);
  }
}
function coefficient(n, k, kind) {
  if (kind === 1) {
    return cycles[n][k];
  }
  if (kind === 3) {
    return (choose(n - 1, k - 1) * factorial[n]) / factorial[k];
  }
  let labelled = 0n;
  for (let i = 1; i <= k; i++) {
    labelled +=
      BigInt((k - i) % 2 ? -1 : 1) * choose(k, i) * BigInt(i) ** BigInt(n);
  }
  return labelled / factorial[k];
}
// Distinguish the block containing one chosen element.
const bell = [1n];
for (let i = 0; i < 50; i++) {
  bell.push(bell.reduce((s, v, j) => s + choose(i, j) * v, 0n));
}
function expected([n, kind]) {
  if (kind === 4) {
    return String(bell[n]);
  }
  const row = Array.from({ length: n }, (_, i) => coefficient(n, i + 1, kind));
  return n === 100
    ? String(row.reduce((a, b) => (a > b ? a : b)))
    : row.join(' ');
}
// For n <= 100, unsigned Lah counts are bounded by n! * 2^n,
// so 3n + 1 decimal digits suffice even for the sum of a row.
// Read entries k in descending order to keep the preceding row intact.
const sources = {
  name: 'partition',
  javascript: `function partition(n, kind, maximum) {
  const width = 3 * n + 1;
  const row = new Array((n + 1) * width).fill(0);
  row[0] = 1;
  for (let i = 1; i < n + 1; i++) {
    let k = i;
    while (k > 0) {
      let factor = k;
      if (kind === 1) factor = i - 1;
      if (kind === 3) factor = i + k - 1;
      let carry = 0;
      for (let j = 0; j < width; j++) {
        const pos = k * width + j;
        const v = factor * row[pos] + row[pos - width] + carry;
        row[pos] = v % 10;
        carry = Math.floor(v / 10);
      }
      k--;
    }
    row[0] = 0;
  }
  let first = 1;
  let last = n;
  if (kind === 4) {
    for (let a = 1; a < n + 1; a++) {
      let extra = 0;
      for (let b = 0; b < width; b++) {
        const sum = row[b] + row[a * width + b] + extra;
        row[b] = sum % 10;
        extra = Math.floor(sum / 10);
      }
    }
    first = 0;
    last = 0;
  } else if (maximum === 1) {
    for (let c = 2; c < n + 1; c++) {
      let d = width - 1;
      while (d > 0 && row[c * width + d] === row[first * width + d]) d--;
      if (row[c * width + d] > row[first * width + d]) first = c;
    }
    last = first;
  }
  let out = "";
  for (let col = first; col < last + 1; col++) {
    if (col > first) out += " ";
    let place = width - 1;
    while (place > 0 && row[col * width + place] === 0) place--;
    while (place >= 0) {
      const digit = row[col * width + place];
      out = \`\${out}\${digit}\`;
      place--;
    }
  }
  return out;
}`,
  python: `def partition(n, kind, maximum):
    width = 3 * n + 1
    row = [0] * ((n + 1) * width)
    row[0] = 1
    for i in range(1, n + 1):
        k = i
        while k > 0:
            factor = k
            if kind == 1:
                factor = i - 1
            if kind == 3:
                factor = i + k - 1
            carry = 0
            for j in range(width):
                pos = k * width + j
                v = factor * row[pos] + row[pos - width] + carry
                row[pos] = v % 10
                carry = v // 10
            k -= 1
        row[0] = 0
    first = 1
    last = n
    if kind == 4:
        for a in range(1, n + 1):
            extra = 0
            for b in range(width):
                value = row[b] + row[a * width + b] + extra
                row[b] = value % 10
                extra = value // 10
        first = 0
        last = 0
    elif maximum == 1:
        for c in range(2, n + 1):
            d = width - 1
            while d > 0 and row[c * width + d] == row[first * width + d]:
                d -= 1
            if row[c * width + d] > row[first * width + d]:
                first = c
        last = first
    out = ""
    for col in range(first, last + 1):
        if col > first:
            out += " "
        place = width - 1
        while place > 0 and row[col * width + place] == 0:
            place -= 1
        while place >= 0:
            digit = row[col * width + place]
            out = f"{out}{digit}"
            place -= 1
    return out`,
  go: `func partition(n int, kind int, maximum int) string {
  width := 3 * n + 1
  row := make([]int, (n + 1) * width)
  row[0] = 1
  for i := 1; i < n + 1; i++ {
    k := i
    for k > 0 {
      factor := k
      if kind == 1 { factor = i - 1 }
      if kind == 3 { factor = i + k - 1 }
      carry := 0
      for j := 0; j < width; j++ {
        pos := k * width + j
        v := factor * row[pos] + row[pos - width] + carry
        row[pos] = v % 10
        carry = v / 10
      }
      k--
    }
    row[0] = 0
  }
  first := 1
  last := n
  if kind == 4 {
    for a := 1; a < n + 1; a++ {
      extra := 0
      for b := 0; b < width; b++ {
        sum := row[b] + row[a * width + b] + extra
        row[b] = sum % 10
        extra = sum / 10
      }
    }
    first = 0
    last = 0
  } else if maximum == 1 {
    for c := 2; c < n + 1; c++ {
      d := width - 1
      for d > 0 && row[c * width + d] == row[first * width + d] { d-- }
      if row[c * width + d] > row[first * width + d] { first = c }
    }
    last = first
  }
  out := ""
  for col := first; col < last + 1; col++ {
    if col > first { out += " " }
    place := width - 1
    for place > 0 && row[col * width + place] == 0 { place-- }
    for place >= 0 {
      digit := row[col * width + place]
      out = fmt.Sprintf("%v%v", out, digit)
      place--
    }
  }
  return out
}`,
  rust: `fn partition(n: i64, kind: i64, maximum: i64) -> String {
  let width = 3 * n + 1;
  let mut row = vec![0; ((n + 1) * width) as usize];
  row[0] = 1;
  for i in 1..n + 1 {
    let mut k = i;
    while k > 0 {
      let mut factor = k;
      if kind == 1 { factor = i - 1; }
      if kind == 3 { factor = i + k - 1; }
      let mut carry = 0;
      for j in 0..width {
        let pos = k * width + j;
        let v = factor * row[pos as usize] + row[(pos - width) as usize] + carry;
        row[pos as usize] = v % 10;
        carry = v / 10;
      }
      k -= 1;
    }
    row[0] = 0;
  }
  let mut first = 1;
  let mut last = n;
  if kind == 4 {
    for a in 1..n + 1 {
      let mut extra = 0;
      for b in 0..width {
        let sum = row[b as usize] + row[(a * width + b) as usize] + extra;
        row[b as usize] = sum % 10;
        extra = sum / 10;
      }
    }
    first = 0;
    last = 0;
  } else if maximum == 1 {
    for c in 2..n + 1 {
      let mut d = width - 1;
      while d > 0 && row[(c * width + d) as usize] == row[(first * width + d) as usize] { d -= 1; }
      if row[(c * width + d) as usize] > row[(first * width + d) as usize] { first = c; }
    }
    last = first;
  }
  let mut out = String::new();
  for col in first..last + 1 {
    if col > first { out.push_str(" "); }
    let mut place = width - 1;
    while place > 0 && row[(col * width + place) as usize] == 0 { place -= 1; }
    while place >= 0 {
      let digit = row[(col * width + place) as usize];
      out = format!("{}{}", out, digit);
      place -= 1;
    }
  }
  out
}`,
};
function triangle(pageid, revision, kind) {
  const rows =
    kind === 4
      ? [...Array.from({ length: 16 }, (_, i) => i), 49, 50]
      : [...Array.from({ length: 12 }, (_, i) => i + 1), 100];
  const inputs = rows.map((n) => [n, kind, Number(n === 100)]);
  return {
    pageid,
    revision,
    inputs,
    expected: inputs.map(expected),
    ...sources,
  };
}
const firstKind = triangle(12485, 420012, 1);
const secondKind = triangle(12486, 419988, 2);
const lah = triangle(12487, 419071, 3);
const bellNumbers = triangle(12442, 420021, 4);
export const partitionTriangles = [firstKind, secondKind, lah, bellNumbers];
