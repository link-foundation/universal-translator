// Reverse edges from unity give an independent BFS for the distances.
// Prefer subtraction, then division by two, then division by three on ties.
function shortest([n, s, summary]) {
  const distance = Array(n + 1).fill(-1),
    queue = [1];
  distance[1] = 0;
  for (const x of queue) {
    for (const y of [x + s, 2 * x, 3 * x]) {
      if (y <= n && distance[y] === -1) {
        distance[y] = distance[x] + 1;
        queue.push(y);
      }
    }
  }
  if (summary) {
    const maximum = Math.max(...distance);
    const worst = queue
      .filter((i) => distance[i] === maximum)
      .sort((a, b) => a - b);
    return [maximum, worst.length, ...worst].join(' ');
  }
  const path = [n];
  while (n > 1) {
    n = [n - s, n / 2, n / 3].find((k) => distance[k] === distance[n] - 1);
    path.push(n);
  }
  return [distance[path[0]], ...path].join(' ');
}
const routes = [1, 2].flatMap((s) => [
  ...Array.from({ length: 10 }, (_, i) => [i + 1, s, 0]),
  [2000, s, 1],
  [20000, s, 1],
]);
const steps = {
  pageid: 12667,
  revision: 418467,
  inputs: routes,
  expected: routes.map(shortest),
  name: `shortest`,
  javascript: `function shortest(n, s, summary) {
  const cost = new Array(n + 1).fill(0);
  const next = new Array(n + 1).fill(0);
  let maximum = 0;
  let count = 1;
  for (let i = 2; i < n + 1; i++) {
    let best = n + 1;
    if (i > s) {
      best = cost[i - s] + 1;
      next[i] = i - s;
    }
    for (let d = 2; d < 4; d++) {
      const q = Math.floor(i / d);
      if (i % d === 0 && cost[q] + 1 < best) {
        best = cost[q] + 1;
        next[i] = q;
      }
    }
    cost[i] = best;
    if (best > maximum) {
      maximum = best;
      count = 0;
    }
    if (best === maximum) {
      count += 1;
    }
  }
  let out = "";
  if (summary === 0) {
    const length = cost[n];
    out = \`\${out}\${length}\`;
    let x = n;
    while (x > 0) {
      out += " ";
      out = \`\${out}\${x}\`;
      x = next[x];
    }
  } else {
    out = \`\${out}\${maximum}\`;
    out += " ";
    out = \`\${out}\${count}\`;
    for (let k = 1; k < n + 1; k++) {
      if (cost[k] === maximum) {
        out += " ";
        out = \`\${out}\${k}\`;
      }
    }
  }
  return out;
}`,
  python: `def shortest(n, s, summary):
    cost = [0] * (n + 1)
    next = [0] * (n + 1)
    maximum = 0
    count = 1
    for i in range(2, n + 1):
        best = n + 1
        if i > s:
            best = cost[i - s] + 1
            next[i] = i - s
        for d in range(2, 4):
            q = i // d
            if i % d == 0 and cost[q] + 1 < best:
                best = cost[q] + 1
                next[i] = q
        cost[i] = best
        if best > maximum:
            maximum = best
            count = 0
        if best == maximum:
            count += 1
    out = ""
    if summary == 0:
        length = cost[n]
        out = f"{out}{length}"
        x = n
        while x > 0:
            out += " "
            out = f"{out}{x}"
            x = next[x]
    else:
        out = f"{out}{maximum}"
        out += " "
        out = f"{out}{count}"
        for k in range(1, n + 1):
            if cost[k] == maximum:
                out += " "
                out = f"{out}{k}"
    return out`,
  go: `func shortest(n int, s int, summary int) string {
  cost := make([]int, n + 1)
  next := make([]int, n + 1)
  maximum := 0
  count := 1
  for i := 2; i < n + 1; i++ {
    best := n + 1
    if i > s {
      best = cost[i - s] + 1
      next[i] = i - s
    }
    for d := 2; d < 4; d++ {
      q := i / d
      if i % d == 0 && cost[q] + 1 < best {
        best = cost[q] + 1
        next[i] = q
      }
    }
    cost[i] = best
    if best > maximum {
      maximum = best
      count = 0
    }
    if best == maximum {
      count += 1
    }
  }
  out := ""
  if summary == 0 {
    length := cost[n]
    out = fmt.Sprintf("%v%v", out, length)
    x := n
    for x > 0 {
      out += " "
      out = fmt.Sprintf("%v%v", out, x)
      x = next[x]
    }
  } else {
    out = fmt.Sprintf("%v%v", out, maximum)
    out += " "
    out = fmt.Sprintf("%v%v", out, count)
    for k := 1; k < n + 1; k++ {
      if cost[k] == maximum {
        out += " "
        out = fmt.Sprintf("%v%v", out, k)
      }
    }
  }
  return out
}`,
  rust: `fn shortest(n: i64, s: i64, summary: i64) -> String {
  let mut cost = vec![0; (n + 1) as usize];
  let mut next = vec![0; (n + 1) as usize];
  let mut maximum = 0;
  let mut count = 1;
  for i in 2..n + 1 {
    let mut best = n + 1;
    if i > s {
      best = cost[(i - s) as usize] + 1;
      next[(i) as usize] = i - s;
    }
    for d in 2..4 {
      let q = i / d;
      if i % d == 0 && cost[(q) as usize] + 1 < best {
        best = cost[(q) as usize] + 1;
        next[(i) as usize] = q;
      }
    }
    cost[(i) as usize] = best;
    if best > maximum {
      maximum = best;
      count = 0;
    }
    if best == maximum {
      count += 1;
    }
  }
  let mut out = String::new();
  if summary == 0 {
    let length = cost[(n) as usize];
    out = format!("{}{}", out, length);
    let mut x = n;
    while x > 0 {
      out.push_str(" ");
      out = format!("{}{}", out, x);
      x = next[(x) as usize];
    }
  } else {
    out = format!("{}{}", out, maximum);
    out.push_str(" ");
    out = format!("{}{}", out, count);
    for k in 1..n + 1 {
      if cost[(k) as usize] == maximum {
        out.push_str(" ");
        out = format!("{}{}", out, k);
      }
    }
  }
  return out;
}`,
};
// Split terms into two limbs so tripling stays in signed 32-bit
// arithmetic even when a trajectory crosses the signed maximum.
// Check against straight integer iteration, collapsing an odd step
// followed by its guaranteed division by two in the maximum search.
function orbit(n) {
  const values = [n];
  while (n > 1) {
    n = n % 2 ? 3 * n + 1 : n / 2;
    values.push(n);
  }
  return [...values, values.length].join(' ');
}
function longest(limit) {
  let best = 0,
    record = 0;
  for (let i = 1; i < limit; i++) {
    let n = i,
      length = 1;
    while (n !== 1) {
      if (n % 2) {
        n = (3 * n + 1) / 2;
        length += 2;
      } else {
        n /= 2;
        length++;
      }
    }
    if (length > record) {
      best = i;
      record = length;
    }
  }
  return `${best} ${record}`;
}
const hailstone = {
  pageid: 3965,
  revision: 420087,
  inputs: [
    [1, 1],
    [27, 27],
    [1, 99999],
  ],
  expected: [orbit(1), orbit(27), longest(100000)],
  name: `hailstone`,
  javascript: `function hailstone(first, last) {
  const lengths = new Array(last + 1).fill(0);
  lengths[1] = 1;
  let out = "";
  let longest = 0;
  let best = 0;
  for (let start = first; start < last + 1; start++) {
    let low = start;
    let high = 0;
    let steps = 0;
    while (high > 0 || (low > 1 && (first === last || low >= start))) {
      if (first === last) {
        out = \`\${out}\${low}\`;
        out += " ";
      }
      if (low % 2 === 0) {
        low = Math.floor(low / 2) + (high % 2) * 50000000;
        high = Math.floor(high / 2);
      } else {
        const product = 3 * low + 1;
        high = 3 * high + Math.floor(product / 100000000);
        low = product % 100000000;
      }
      steps += 1;
    }
    steps += lengths[low];
    lengths[start] = steps;
    if (steps > longest) {
      longest = steps;
      best = start;
    }
  }
  if (first === last) {
    out += "1 ";
  } else {
    out = \`\${out}\${best}\`;
    out += " ";
  }
  out = \`\${out}\${longest}\`;
  return out;
}`,
  python: `def hailstone(first, last):
    lengths = [0] * (last + 1)
    lengths[1] = 1
    out = ""
    longest = 0
    best = 0
    for start in range(first, last + 1):
        low = start
        high = 0
        steps = 0
        while high > 0 or (low > 1 and (first == last or low >= start)):
            if first == last:
                out = f"{out}{low}"
                out += " "
            if low % 2 == 0:
                low = low // 2 + (high % 2) * 50000000
                high = high // 2
            else:
                product = 3 * low + 1
                high = 3 * high + product // 100000000
                low = product % 100000000
            steps += 1
        steps += lengths[low]
        lengths[start] = steps
        if steps > longest:
            longest = steps
            best = start
    if first == last:
        out += "1 "
    else:
        out = f"{out}{best}"
        out += " "
    out = f"{out}{longest}"
    return out`,
  go: `func hailstone(first int, last int) string {
  lengths := make([]int, last + 1)
  lengths[1] = 1
  out := ""
  longest := 0
  best := 0
  for start := first; start < last + 1; start++ {
    low := start
    high := 0
    steps := 0
    for high > 0 || (low > 1 && (first == last || low >= start)) {
      if first == last {
        out = fmt.Sprintf("%v%v", out, low)
        out += " "
      }
      if low % 2 == 0 {
        low = low / 2 + (high % 2) * 50000000
        high = high / 2
      } else {
        product := 3 * low + 1
        high = 3 * high + product / 100000000
        low = product % 100000000
      }
      steps += 1
    }
    steps += lengths[low]
    lengths[start] = steps
    if steps > longest {
      longest = steps
      best = start
    }
  }
  if first == last {
    out += "1 "
  } else {
    out = fmt.Sprintf("%v%v", out, best)
    out += " "
  }
  out = fmt.Sprintf("%v%v", out, longest)
  return out
}`,
  rust: `fn hailstone(first: i64, last: i64) -> String {
  let mut lengths = vec![0; (last + 1) as usize];
  lengths[(1) as usize] = 1;
  let mut out = String::new();
  let mut longest = 0;
  let mut best = 0;
  for start in first..last + 1 {
    let mut low = start;
    let mut high = 0;
    let mut steps = 0;
    while high > 0 || (low > 1 && (first == last || low >= start)) {
      if first == last {
        out = format!("{}{}", out, low);
        out.push_str(" ");
      }
      if low % 2 == 0 {
        low = low / 2 + (high % 2) * 50000000;
        high = high / 2;
      } else {
        let product = 3 * low + 1;
        high = 3 * high + product / 100000000;
        low = product % 100000000;
      }
      steps += 1;
    }
    steps += lengths[(low) as usize];
    lengths[(start) as usize] = steps;
    if steps > longest {
      longest = steps;
      best = start;
    }
  }
  if first == last {
    out.push_str("1 ");
  } else {
    out = format!("{}{}", out, best);
    out.push_str(" ");
  }
  out = format!("{}{}", out, longest);
  return out;
}`,
};
export const integerPaths = [steps, hailstone];
