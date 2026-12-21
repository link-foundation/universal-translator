// Let E be Euler's product. Independently divide E² by Jacobi's
// series for E³ to obtain the coefficients of 1/E in BigInt arithmetic.
// Use exact counts by number of parts as a conjugate-partition check
// for the columns classified by largest part.
function reference(n) {
  const sparse = [[0, 1n]];
  for (let i = 1; i * (3 * i - 1) <= 2 * n; i++) {
    const sign = i % 2 ? -1n : 1n;
    sparse.push([(i * (3 * i - 1)) / 2, sign], [(i * (3 * i + 1)) / 2, sign]);
  }
  const p = Array(n + 1).fill(0n);
  for (const [a, s] of sparse) {
    for (const [b, t] of sparse) {
      if (a + b <= n) {
        p[a + b] += s * t;
      }
    }
  }
  const terms = [];
  for (let j = 1; j * (j + 1) <= 2 * n; j++) {
    terms.push([(j * (j + 1)) / 2, BigInt(j % 2 ? 2 * j + 1 : -2 * j - 1)]);
  }
  for (let m = 1; m <= n; m++) {
    let total = p[m];
    for (const [offset, multiplier] of terms) {
      if (offset > m) {
        break;
      }
      total += p[m - offset] * multiplier;
    }
    p[m] = total;
  }
  return p;
}
const totals = reference(12345);
function row(n) {
  const parts = [[1]];
  for (let i = 1; i <= n; i++) {
    parts[i] = [0];
    for (let k = 1; k <= i; k++) {
      parts[i].push(parts[i - 1][k - 1] + (parts[i - k][k] ?? 0));
    }
  }
  const result = parts[n].slice(1);
  if (BigInt(result.reduce((a, b) => a + b)) !== totals[n]) {
    throw new Error('Partition row mismatch');
  }
  return result.join(' ');
}
// Each row sum counts all partitions, so Euler's pentagonal recurrence
// computes G(n) without materializing the triangle. For n <= 12345,
// ten base-10^12 limbs suffice. The bias keeps divisions nonnegative.
const sources = {
  name: 'partitions',
  javascript: `function partitions(n, columns) {
  let out = "";
  if (columns === 1) {
    const ways = new Array(n + 1).fill(0);
    ways[0] = 1;
    for (let k = 1; k < n + 1; k++) {
      for (let r = k; r < n + 1; r++) ways[r] += ways[r - k];
      const entry = ways[n - k];
      if (k > 1) out += " ";
      out = \`\${out}\${entry}\`;
    }
    return out;
  }
  const base = 1000000000000;
  const table = new Array((n + 1) * 10).fill(0);
  table[0] = 1;
  for (let m = 1; m < n + 1; m++) {
    let i = 1;
    let offset = 1;
    let sign = 1;
    while (offset <= m) {
      for (let j = 0; j < 10; j++) {
        const pos = (m - offset) * 10 + j;
        let v = table[pos];
        if (offset + i <= m) v += table[pos - 10 * i];
        table[m * 10 + j] += sign * v;
      }
      sign = -sign;
      offset += 3 * i + 1;
      i++;
    }
    let carry = 0;
    for (let d = 0; d < 10; d++) {
      const index = m * 10 + d;
      const value = table[index] + 256 * base + carry;
      table[index] = value % base;
      carry = Math.floor(value / base) - 256;
    }
    if (carry !== 0) return "overflow";
  }
  let end = n * 10 + 9;
  while (end >= n * 10) {
    let step = 100000000000;
    while (step > 0) {
      const digit = Math.floor(table[end] / step) % 10;
      if (digit > 0 || out !== "") out = \`\${out}\${digit}\`;
      step = Math.floor(step / 10);
    }
    end--;
  }
  return out;
}`,
  python: `def partitions(n, columns):
    out = ""
    if columns == 1:
        ways = [0] * (n + 1)
        ways[0] = 1
        for k in range(1, n + 1):
            for r in range(k, n + 1):
                ways[r] += ways[r - k]
            entry = ways[n - k]
            if k > 1:
                out += " "
            out = f"{out}{entry}"
        return out
    base = 1000000000000
    table = [0] * ((n + 1) * 10)
    table[0] = 1
    for m in range(1, n + 1):
        i = 1
        offset = 1
        sign = 1
        while offset <= m:
            for j in range(10):
                pos = (m - offset) * 10 + j
                v = table[pos]
                if offset + i <= m:
                    v += table[pos - 10 * i]
                table[m * 10 + j] += sign * v
            sign = -sign
            offset += 3 * i + 1
            i += 1
        carry = 0
        for d in range(10):
            index = m * 10 + d
            value = table[index] + 256 * base + carry
            table[index] = value % base
            carry = value // base - 256
        if carry != 0:
            return "overflow"
    end = n * 10 + 9
    while end >= n * 10:
        step = 100000000000
        while step > 0:
            digit = (table[end] // step) % 10
            if digit > 0 or out != "":
                out = f"{out}{digit}"
            step = step // 10
        end -= 1
    return out`,
  go: `func partitions(n int, columns int) string {
  out := ""
  if columns == 1 {
    ways := make([]int, n + 1)
    ways[0] = 1
    for k := 1; k < n + 1; k++ {
      for r := k; r < n + 1; r++ { ways[r] += ways[r - k] }
      entry := ways[n - k]
      if k > 1 { out += " " }
      out = fmt.Sprintf("%v%v", out, entry)
    }
    return out
  }
  base := 1000000000000
  table := make([]int, (n + 1) * 10)
  table[0] = 1
  for m := 1; m < n + 1; m++ {
    i := 1
    offset := 1
    sign := 1
    for offset <= m {
      for j := 0; j < 10; j++ {
        pos := (m - offset) * 10 + j
        v := table[pos]
        if offset + i <= m { v += table[pos - 10 * i] }
        table[m * 10 + j] += sign * v
      }
      sign = -sign
      offset += 3 * i + 1
      i++
    }
    carry := 0
    for d := 0; d < 10; d++ {
      index := m * 10 + d
      value := table[index] + 256 * base + carry
      table[index] = value % base
      carry = value / base - 256
    }
    if carry != 0 { return "overflow" }
  }
  end := n * 10 + 9
  for end >= n * 10 {
    step := 100000000000
    for step > 0 {
      digit := (table[end] / step) % 10
      if digit > 0 || out != "" { out = fmt.Sprintf("%v%v", out, digit) }
      step = step / 10
    }
    end--
  }
  return out
}`,
  rust: `fn partitions(n: i64, columns: i64) -> String {
  let mut out = String::new();
  if columns == 1 {
    let mut ways = vec![0; (n + 1) as usize];
    ways[0] = 1;
    for k in 1..n + 1 {
      for r in k..n + 1 {
        let increment = ways[(r - k) as usize];
        ways[r as usize] += increment;
      }
      let entry = ways[(n - k) as usize];
      if k > 1 { out.push_str(" "); }
      out = format!("{}{}", out, entry);
    }
    return out;
  }
  let base: i64 = 1000000000000;
  let mut table = vec![0; ((n + 1) * 10) as usize];
  table[0] = 1;
  for m in 1..n + 1 {
    let mut i = 1;
    let mut offset = 1;
    let mut sign = 1;
    while offset <= m {
      for j in 0..10 {
        let pos = (m - offset) * 10 + j;
        let mut v = table[pos as usize];
        if offset + i <= m { v += table[(pos - 10 * i) as usize]; }
        table[(m * 10 + j) as usize] += sign * v;
      }
      sign = -sign;
      offset += 3 * i + 1;
      i += 1;
    }
    let mut carry = 0;
    for d in 0..10 {
      let index = m * 10 + d;
      let value = table[index as usize] + 256 * base + carry;
      table[index as usize] = value % base;
      carry = value / base - 256;
    }
    if carry != 0 { return String::from("overflow"); }
  }
  let mut end = n * 10 + 9;
  while end >= n * 10 {
    let mut step = 100000000000;
    while step > 0 {
      let digit = (table[end as usize] / step) % 10;
      if digit > 0 || out != "" { out = format!("{}{}", out, digit); }
      step = step / 10;
    }
    end -= 1;
  }
  out
}`,
};
const samples = [0, 1, 2, 4, 10, 100, 1000, 6666];
const p = {
  pageid: 13099,
  revision: 418674,
  inputs: samples.map((n) => [n, 0]),
  expected: samples.map((n) => String(totals[n])),
  ...sources,
};
const triangle = Array.from({ length: 25 }, (_, i) => i + 1);
const full = [23, 123, 1234, 12345];
const names = {
  pageid: 9508,
  revision: 420199,
  inputs: [...triangle.map((n) => [n, 1]), ...full.map((n) => [n, 0])],
  expected: [...triangle.map(row), ...full.map((n) => String(totals[n]))],
  ...sources,
};
export const partitionTotals = [p, names];
