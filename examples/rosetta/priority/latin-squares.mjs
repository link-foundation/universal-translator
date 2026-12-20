// Randomized generation accepts one independent uniform offset per cell.
// Every Latin square has a nonzero chance because its entries can all
// be tried first. The harness supplies reproducible draws for the probes.
// In reduced mode a zero selection counts all squares. Positive indices
// request individual squares, in lexicographic order, starting at one.
function draws(n, seed) {
  let state = seed;
  return Array.from({ length: n * n }, () => {
    state = (state * 48271) % 2147483647;
    return state % n;
  });
}
function squares(n, offsets, reduced) {
  const result = [];
  const rows = [];
  function search(row) {
    if (rows.length === n) {
      result.push(
        rows
          .map((values) => values.map((v) => v + Number(reduced)).join(' '))
          .join('\n')
      );
      return;
    }
    if (row.length === n) {
      rows.push(row);
      search([]);
      rows.pop();
      return;
    }
    const offset = offsets[rows.length * n + row.length] ?? 0;
    for (let i = 0; i < n; i++) {
      const v = (offset + i) % n;
      if (
        reduced &&
        (!rows.length || !row.length) &&
        v !== rows.length + row.length
      ) {
        continue;
      }
      if (row.includes(v) || rows.some((values) => values[row.length] === v)) {
        continue;
      }
      search([...row, v]);
      if (!reduced && result.length) {
        return;
      }
    }
  }
  search([]);
  return result;
}
const sources = {
  javascript: `function latin(n, reduced, ordinal, offsets, known) {
  const size = n * n;
  const row = new Array(size).fill(0);
  const col = new Array(size).fill(0);
  const grid = new Array(size).fill(0);
  const tried = new Array(size).fill(0);
  let count = 0;
  let pos = 0;
  while (pos >= 0 && (ordinal === 0 || count < ordinal)) {
    const r = Math.floor(pos / n);
    const c = pos % n;
    let limit = n;
    if (reduced === 1 && (r === 0 || c === 0)) {
      limit = 1;
    }
    if (tried[pos] >= limit) {
      tried[pos] = 0;
      pos--;
      if (pos >= 0) {
        row[Math.floor(pos / n) * n + grid[pos]] = 0;
        col[pos % n * n + grid[pos]] = 0;
      }
    } else {
      let v = tried[pos];
      if (reduced === 0) {
        v = (v + offsets[pos]) % n;
      } else if (limit === 1) {
        v = r + c;
      }
      tried[pos]++;
      if (row[r * n + v] === 0 && col[c * n + v] === 0) {
        grid[pos] = v;
        if (pos === size - 1) {
          count++;
        } else {
          row[r * n + v] = 1;
          col[c * n + v] = 1;
          pos++;
        }
      }
    }
  }
  if (ordinal === 0) {
    let total = count * n;
    for (let k = 1; k < n; k++) {
      total *= k * k;
    }
    return \`\${n} \${count} \${total} \${known}\`;
  }
  let out = "";
  for (let i = 0; i < size; i++) {
    if (i > 0) {
      if (i % n === 0) {
        out += "\\n";
      } else {
        out += " ";
      }
    }
    const value = grid[i] + reduced;
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def latin(n, reduced, ordinal, offsets, known):
    size = n * n
    row = [0] * size
    col = [0] * size
    grid = [0] * size
    tried = [0] * size
    count = 0
    pos = 0
    while pos >= 0 and (ordinal == 0 or count < ordinal):
        r = pos // n
        c = pos % n
        limit = n
        if reduced == 1 and (r == 0 or c == 0):
            limit = 1
        if tried[pos] >= limit:
            tried[pos] = 0
            pos -= 1
            if pos >= 0:
                row[pos // n * n + grid[pos]] = 0
                col[pos % n * n + grid[pos]] = 0
        else:
            v = tried[pos]
            if reduced == 0:
                v = (v + offsets[pos]) % n
            elif limit == 1:
                v = r + c
            tried[pos] += 1
            if row[r * n + v] == 0 and col[c * n + v] == 0:
                grid[pos] = v
                if pos == size - 1:
                    count += 1
                else:
                    row[r * n + v] = 1
                    col[c * n + v] = 1
                    pos += 1
    if ordinal == 0:
        total = count * n
        for k in range(1, n):
            total *= k * k
        return f"{n} {count} {total} {known}"
    out = ""
    for i in range(size):
        if i > 0:
            if i % n == 0:
                out += "\\n"
            else:
                out += " "
        value = grid[i] + reduced
        out = f"{out}{value}"
    return out`,
  go: `func latin(n int, reduced int, ordinal int, offsets []int, known int) string {
  size := n * n
  row := make([]int, size)
  col := make([]int, size)
  grid := make([]int, size)
  tried := make([]int, size)
  count := 0
  pos := 0
  for pos >= 0 && (ordinal == 0 || count < ordinal) {
    r := pos / n
    c := pos % n
    limit := n
    if reduced == 1 && (r == 0 || c == 0) {
      limit = 1
    }
    if tried[pos] >= limit {
      tried[pos] = 0
      pos--
      if pos >= 0 {
        row[pos / n * n + grid[pos]] = 0
        col[pos % n * n + grid[pos]] = 0
      }
    } else {
      v := tried[pos]
      if reduced == 0 {
        v = (v + offsets[pos]) % n
      } else if limit == 1 {
        v = r + c
      }
      tried[pos]++
      if row[r * n + v] == 0 && col[c * n + v] == 0 {
        grid[pos] = v
        if pos == size - 1 {
          count++
        } else {
          row[r * n + v] = 1
          col[c * n + v] = 1
          pos++
        }
      }
    }
  }
  if ordinal == 0 {
    total := count * n
    for k := 1; k < n; k++ {
      total *= k * k
    }
    return fmt.Sprintf("%v %v %v %v", n, count, total, known)
  }
  out := ""
  for i := 0; i < size; i++ {
    if i > 0 {
      if i % n == 0 {
        out += "\\n"
      } else {
        out += " "
      }
    }
    value := grid[i] + reduced
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn latin(n: i64, reduced: i64, ordinal: i64, offsets: Vec<i64>, known: i64) -> String {
  let size = n * n;
  let mut row = vec![0; size as usize];
  let mut col = vec![0; size as usize];
  let mut grid = vec![0; size as usize];
  let mut tried = vec![0; size as usize];
  let mut count = 0;
  let mut pos = 0;
  while pos >= 0 && (ordinal == 0 || count < ordinal) {
    let r = pos / n;
    let c = pos % n;
    let mut limit = n;
    if reduced == 1 && (r == 0 || c == 0) {
      limit = 1;
    }
    if tried[pos as usize] >= limit {
      tried[pos as usize] = 0;
      pos -= 1;
      if pos >= 0 {
        row[(pos / n * n + grid[pos as usize]) as usize] = 0;
        col[(pos % n * n + grid[pos as usize]) as usize] = 0;
      }
    } else {
      let mut v = tried[pos as usize];
      if reduced == 0 {
        v = (v + offsets[pos as usize]) % n;
      } else if limit == 1 {
        v = r + c;
      }
      tried[pos as usize] += 1;
      if row[(r * n + v) as usize] == 0 && col[(c * n + v) as usize] == 0 {
        grid[pos as usize] = v;
        if pos == size - 1 {
          count += 1;
        } else {
          row[(r * n + v) as usize] = 1;
          col[(c * n + v) as usize] = 1;
          pos += 1;
        }
      }
    }
  }
  if ordinal == 0 {
    let mut total = count * n;
    for k in 1..n {
      total *= k * k;
    }
    return format!("{} {} {} {}", n, count, total, known);
  }
  let mut out = String::new();
  for i in 0..size {
    if i > 0 {
      if i % n == 0 {
        out.push_str("\\n");
      } else {
        out.push_str(" ");
      }
    }
    let value = grid[i as usize] + reduced;
    out = format!("{}{}", out, value);
  }
  return out;
}`,
};
const samples = [
  [5, 42],
  [5, 192],
  [2, 9],
  [4, 202],
];
const randomized = {
  pageid: 12398,
  revision: 417574,
  name: 'latin',
  inputs: samples.map(([n, seed]) => [n, 0, 1, draws(n, seed), 0]),
  expected: samples.map(([n, seed]) => squares(n, draws(n, seed), false)[0]),
  ...sources,
};
// OEIS A002860 total counts, with reduced counts.
const totals = [1, 2, 12, 576, 161280, 812851200];
const reducedCounts = [1, 1, 1, 4, 56, 9408];
const reduced = {
  pageid: 12448,
  revision: 418662,
  name: 'latin',
  inputs: [
    ...[1, 2, 3, 4].map((g) => [4, 1, g, [], 0]),
    ...totals.map((v, i) => [i + 1, 1, 0, [], v]),
  ],
  expected: [
    ...squares(4, [], true),
    ...totals.map((v, i) => [i + 1, reducedCounts[i], v, v].join(' ')),
  ],
  ...sources,
};
export const latinSquares = [randomized, reduced];
