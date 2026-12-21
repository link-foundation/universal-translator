import { withText } from './strings.mjs';

// Top-down reference. Describe every optimal plan by its complete
// parenthesization, choosing the leftmost split on ties.
const dimensions = [
  [1, 5, 25, 30, 100, 70, 2, 1, 100, 250, 1, 1000, 2],
  [1000, 1, 500, 12, 1, 700, 2500, 3, 2, 5, 14, 10],
  [5, 6, 3, 1],
  [3, 5],
  [2, 2, 2, 2],
  [8, 2, 9, 3, 4, 6],
];
function optimal(d) {
  const memo = new Map();
  function plan(lo, hi) {
    if (lo + 1 === hi) {
      return [0, `A${hi}`];
    }
    const key = `${lo},${hi}`;
    if (!memo.has(key)) {
      let best = [Infinity, ''];
      for (let p = lo + 1; p < hi; p++) {
        const [a, x] = plan(lo, p),
          [b, y] = plan(p, hi);
        const cost = a + b + d[lo] * d[p] * d[hi];
        if (cost < best[0]) {
          best = [cost, `(${x}*${y})`];
        }
      }
      memo.set(key, best);
    }
    return memo.get(key);
  }
  return plan(0, d.length - 1).join(' ');
}
const chain = {
  pageid: 11907,
  revision: 418342,
  name: 'chain',
  inputs: dimensions.map((d) => [d]),
  expected: dimensions.map(optimal),
  javascript: `function chain(d) {
  const n = d.length;
  const cost = new Array(n * n).fill(0);
  const plan = new Array(n * n).fill("");
  for (let j = 1; j < n; j++) {
    plan[(j - 1) * n + j] = \`A\${j}\`;
    for (let i = j - 2; i >= 0; i--) {
      const index = i * n + j;
      for (let k = i + 1; k < j; k++) {
        const a = i * n + k;
        const b = k * n + j;
        const candidate = cost[a] + cost[b] + d[i] * d[k] * d[j];
        if (k === i + 1 || candidate < cost[index]) {
          cost[index] = candidate;
          plan[index] = \`(\${plan[a]}*\${plan[b]})\`;
        }
      }
    }
  }
  const last = n - 1;
  return \`\${cost[last]} \${plan[last]}\`;
}`,
  python: `def chain(d):
    n = len(d)
    costs = [0] * (n * n)
    lines = [""] * (n * n)
    for t in range(1, n):
        lines[t * n + t - 1] = f"A{t}"
    for width in range(2, n):
        for i in range(n - width):
            j = i + width
            best = -1
            index = j * n + i
            for k in range(i + 1, j):
                left = k * n + i
                right = j * n + k
                val = costs[left] + costs[right] + d[i] * d[j] * d[k]
                if best < 0 or val < best:
                    best = val
                    lines[index] = f"({lines[left]}*{lines[right]})"
            costs[index] = best
    result = (n - 1) * n
    return f"{costs[result]} {lines[result]}"`,
  go: `func chain(d []int) string {
    n := len(d)
    cost := make([]int, n * n)
    plan := make([]string, n * n)
    for i := n - 2; i >= 0; i-- {
        number := i + 1
        plan[i * n + number] = fmt.Sprintf("A%v", number)
        for j := i + 2; j < n; j++ {
            p := i * n + j
            for k := j - 1; k > i; k-- {
                x := i * n + k
                y := k * n + j
                value := cost[x] + cost[y] + d[i] * d[j] * d[k]
                if k == j - 1 || value <= cost[p] {
                    cost[p] = value
                    plan[p] = fmt.Sprintf("(%v*%v)", plan[x], plan[y])
                }
            }
        }
    }
    last := n - 1
    return fmt.Sprintf("%v %v", cost[last], plan[last])
}`,
  rust: `fn chain(d: Vec<i64>) -> String {
    let n = d.len() as i64;
    let size = n * n;
    let mut costs = vec![0; size as usize];
    let mut plans = vec![String::new(); size as usize];
    for j in 1..n {
        plans[((j - 1) * n + j) as usize] = format!("A{}", j);
    }
    for width in 2..n {
        for start in 0..n - width {
            let end = start + width;
            let index = start * n + end;
            for k in start + 1..end {
                let left = start * n + k;
                let right = k * n + end;
                let extra = d[start as usize] * d[k as usize] * d[end as usize];
                let price = costs[left as usize] + costs[right as usize] + extra;
                if k == start + 1 || price < costs[index as usize] {
                    costs[index as usize] = price;
                    plans[index as usize] = format!("({}*{})", plans[left as usize], plans[right as usize]);
                }
            }
        }
    }
    let final_index = n - 1;
    return format!("{} {}", costs[final_index as usize], plans[final_index as usize]);
}`,
};

// Shortest paths over consumed prefix lengths produce the reference
// alignment. Break ties in substitution, deletion, insertion order.
const pairs = [
  ['rosettacode', 'raisethysword'],
  ['place', 'palace'],
  ['kitten', 'sitting'],
  ['🍀a', 'b🍀a'],
  ['a', ''],
  ['', 'b'],
  ['', ''],
  ['ab', 'ba'],
];
function path(a, b) {
  const left = [...a],
    right = [...b];
  const queue = [[0, '', 0, 0, '', '']],
    seen = new Set();
  while (queue.length) {
    queue.sort(
      ([aCost, aKey], [bCost, bKey]) => aCost - bCost || (aKey < bKey ? -1 : 1)
    );
    const [cost, key, i, j, x, y] = queue.shift();
    if (i === left.length && j === right.length) {
      return `${x}\n${y}`;
    }
    const state = `${i},${j}`;
    if (seen.has(state)) {
      continue;
    }
    seen.add(state);
    if (i < left.length && j < right.length) {
      queue.push([
        cost + Number(left[i] !== right[j]),
        `${key}0`,
        i + 1,
        j + 1,
        x + left[i],
        y + right[j],
      ]);
    }
    if (i < left.length) {
      queue.push([cost + 1, `${key}1`, i + 1, j, x + left[i], `${y}-`]);
    }
    if (j < right.length) {
      queue.push([cost + 1, `${key}2`, i, j + 1, `${x}-`, y + right[j]]);
    }
  }
  throw new Error('Unreachable alignment');
}
const alignment = withText({
  pageid: 9524,
  revision: 417430,
  name: 'align',
  inputs: pairs,
  expected: pairs.map(([a, b]) => path(a, b)),
  javascript: `function align(a, b) {
  const m = ut_scalar_length(a);
  const n = ut_scalar_length(b);
  const w = n + 1;
  const cost = new Array((m + 1) * w).fill(0);
  const step = new Array((m + 1) * w).fill(0);
  for (let i = m; i >= 0; i--) {
    for (let j = n; j >= 0; j--) {
      const p = i * w + j;
      if (i === m) {
        cost[p] = n - j;
        step[p] = 2;
      } else if (j === n) {
        cost[p] = m - i;
        step[p] = 1;
      } else {
        cost[p] = cost[p + w + 1];
        if (ut_scalar_at(a, i) !== ut_scalar_at(b, j)) {
          cost[p] += 1;
        }
        if (cost[p + w] + 1 < cost[p]) {
          cost[p] = cost[p + w] + 1;
          step[p] = 1;
        }
        if (cost[p + 1] + 1 < cost[p]) {
          cost[p] = cost[p + 1] + 1;
          step[p] = 2;
        }
      }
    }
  }
  let x = "";
  let y = "";
  let row = 0;
  let col = 0;
  while (row < m || col < n) {
    const move = step[row * w + col];
    if (move === 2) {
      x += "-";
    } else {
      x += ut_scalar_at(a, row);
      row++;
    }
    if (move === 1) {
      y += "-";
    } else {
      y += ut_scalar_at(b, col);
      col++;
    }
  }
  x += "\\n";
  x += y;
  return x;
}`,
  python: `def align(a, b):
    m = ut_scalar_length(a)
    n = ut_scalar_length(b)
    stride = m + 1
    dist = [0] * (stride * (n + 1))
    for i in range(m + 1):
        dist[n * stride + i] = m - i
    for j in range(n + 1):
        dist[j * stride + m] = n - j
    for u in range(n):
        col = n - u - 1
        for v in range(m):
            row = m - v - 1
            index = col * stride + row
            best = dist[index + stride + 1]
            if ut_scalar_at(a, row) != ut_scalar_at(b, col):
                best += 1
            if dist[index + 1] + 1 < best:
                best = dist[index + 1] + 1
            if dist[index + stride] + 1 < best:
                best = dist[index + stride] + 1
            dist[index] = best
    x = ""
    y = ""
    r = 0
    c = 0
    while r < m or c < n:
        pos = c * stride + r
        if r < m and c < n and (ut_scalar_at(a, r) == ut_scalar_at(b, c) or dist[pos] == 1 + dist[pos + stride + 1]):
            x += ut_scalar_at(a, r)
            y += ut_scalar_at(b, c)
            r += 1
            c += 1
        elif r < m and dist[pos] == dist[pos + 1] + 1:
            x += ut_scalar_at(a, r)
            y += "-"
            r += 1
        else:
            x += "-"
            y += ut_scalar_at(b, c)
            c += 1
    x += "\\n"
    x += y
    return x`,
  go: `func align(a string, b string) string {
    m := ut_scalar_length(a)
    n := ut_scalar_length(b)
    width := n + 1
    d := make([]int, (m + 1) * width)
    for i := m; i >= 0; i-- {
        d[i * width + n] = m - i
        for j := n - 1; j >= 0; j-- {
            index := i * width + j
            d[index] = d[index + 1] + 1
            if i < m {
                value := d[index + width + 1]
                if ut_scalar_at(a, i) != ut_scalar_at(b, j) {
                    value++
                }
                if value < d[index] {
                    d[index] = value
                }
                if d[index + width] + 1 < d[index] {
                    d[index] = d[index + width] + 1
                }
            }
        }
    }
    left := ""
    right := ""
    r := 0
    c := 0
    for r < m || c < n {
        p := r * width + c
        if r < m && c < n && (ut_scalar_at(a, r) == ut_scalar_at(b, c) || d[p] == d[p + width + 1] + 1) {
            left += ut_scalar_at(a, r)
            right += ut_scalar_at(b, c)
            r++
            c++
        } else if r < m && d[p] == d[p + width] + 1 {
            left += ut_scalar_at(a, r)
            right += "-"
            r++
        } else {
            left += "-"
            right += ut_scalar_at(b, c)
            c++
        }
    }
    left += "\\n"
    left += right
    return left
}`,
  rust: `fn align(a: &str, b: &str) -> String {
    let m = ut_scalar_length(a);
    let n = ut_scalar_length(b);
    let w = n + 1;
    let size = (m + 1) * w;
    let mut dist = vec![0; size as usize];
    let mut moves = vec![0; size as usize];
    for u in 0..m + 1 {
        let i = m - u;
        for v in 0..n + 1 {
            let j = n - v;
            let p = i * w + j;
            if i == m {
                dist[p as usize] = v;
                moves[p as usize] = 2;
            } else if j == n {
                dist[p as usize] = u;
                moves[p as usize] = 1;
            } else {
                let mut best = dist[(p + w + 1) as usize];
                if ut_scalar_at(a, i) != ut_scalar_at(b, j) {
                    best += 1;
                }
                if dist[(p + w) as usize] + 1 < best {
                    best = dist[(p + w) as usize] + 1;
                    moves[p as usize] = 1;
                }
                if dist[(p + 1) as usize] + 1 < best {
                    best = dist[(p + 1) as usize] + 1;
                    moves[p as usize] = 2;
                }
                dist[p as usize] = best;
            }
        }
    }
    let mut x = String::new();
    let mut y = String::new();
    let mut row = 0;
    let mut col = 0;
    while row < m || col < n {
        let direction = moves[(row * w + col) as usize];
        if direction == 2 {
            x.push_str("-");
        } else {
            x.push_str(&ut_scalar_at(a, row));
            row += 1;
        }
        if direction == 1 {
            y.push_str("-");
        } else {
            y.push_str(&ut_scalar_at(b, col));
            col += 1;
        }
    }
    x.push_str("\\n");
    x.push_str(&y);
    return x;
}`,
});
export const optimalPlans = [chain, alignment];
