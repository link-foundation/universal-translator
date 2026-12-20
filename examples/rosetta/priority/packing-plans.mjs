// Optimize bounded units by dynamic programming. Each table row adds
// one kind of item. Record the chosen quantity for reconstruction.
const solver = {
  javascript: `function pack(names, weights, values, stock, capacity) {
  const size = names.length;
  const stride = capacity + 1;
  const best = new Array((size + 1) * stride).fill(0);
  const taken = new Array((size + 1) * stride).fill(0);
  for (let i = 0; i < size; i++) {
    for (let w = 0; w <= capacity; w++) {
      const row = i * stride + w;
      best[row + stride] = best[row];
      let q = 1;
      while (q <= stock[i] && q * weights[i] <= w) {
        const gain = best[row - q * weights[i]] + q * values[i];
        if (gain > best[row + stride]) {
          best[row + stride] = gain;
          taken[row + stride] = q;
        }
        q++;
      }
    }
  }
  let remaining = capacity;
  let index = size;
  let out = "";
  while (index > 0) {
    const count = taken[index * stride + remaining];
    index--;
    if (count > 0) {
      remaining -= count * weights[index];
      out = \`\${names[index]} \${count}\\n\${out}\`;
    }
  }
  const weight = capacity - remaining;
  return \`\${out}weight \${weight}\`;
}`,
  python: `def pack(names, weights, values, stock, capacity):
    size = len(names)
    stride = capacity + 1
    best = [0] * ((size + 1) * stride)
    taken = [0] * ((size + 1) * stride)
    for i in range(size):
        for w in range(capacity + 1):
            row = i * stride + w
            best[row + stride] = best[row]
            q = 1
            while q <= stock[i] and q * weights[i] <= w:
                gain = best[row - q * weights[i]] + q * values[i]
                if gain > best[row + stride]:
                    best[row + stride] = gain
                    taken[row + stride] = q
                q += 1
    remaining = capacity
    index = size
    out = ""
    while index > 0:
        count = taken[index * stride + remaining]
        index -= 1
        if count > 0:
            remaining -= count * weights[index]
            out = f"{names[index]} {count}\\n{out}"
    weight = capacity - remaining
    return f"{out}weight {weight}"`,
  go: `func pack(names []string, weights []int, values []int, stock []int, capacity int) string {
  size := len(names)
  stride := capacity + 1
  best := make([]int, (size + 1) * stride)
  taken := make([]int, (size + 1) * stride)
  for i := 0; i < size; i++ {
    for w := 0; w <= capacity; w++ {
      row := i * stride + w
      best[row + stride] = best[row]
      q := 1
      for q <= stock[i] && q * weights[i] <= w {
        gain := best[row - q * weights[i]] + q * values[i]
        if gain > best[row + stride] {
          best[row + stride] = gain
          taken[row + stride] = q
        }
        q++
      }
    }
  }
  remaining := capacity
  index := size
  out := ""
  for index > 0 {
    count := taken[index * stride + remaining]
    index--
    if count > 0 {
      remaining -= count * weights[index]
      out = fmt.Sprintf("%v %v\\n%v", names[index], count, out)
    }
  }
  weight := capacity - remaining
  return fmt.Sprintf("%vweight %v", out, weight)
}`,
  rust: `fn pack(names: Vec<String>, weights: Vec<i64>, values: Vec<i64>, stock: Vec<i64>, capacity: i64) -> String {
  let size = names.len() as i64;
  let stride = capacity + 1;
  let mut best = vec![0; ((size + 1) * stride) as usize];
  let mut taken = vec![0; ((size + 1) * stride) as usize];
  for i in 0..size {
    for w in 0..capacity + 1 {
      let row = i * stride + w;
      best[(row + stride) as usize] = best[row as usize];
      let mut q = 1;
      while q <= stock[i as usize] && q * weights[i as usize] <= w {
        let gain = best[(row - q * weights[i as usize]) as usize] + q * values[i as usize];
        if gain > best[(row + stride) as usize] {
          best[(row + stride) as usize] = gain;
          taken[(row + stride) as usize] = q;
        }
        q += 1;
      }
    }
  }
  let mut remaining = capacity;
  let mut index = size;
  let mut out = String::new();
  while index > 0 {
    let count = taken[(index * stride + remaining) as usize];
    index -= 1;
    if count > 0 {
      remaining -= count * weights[index as usize];
      out = format!("{} {}\\n{}", names[index as usize], count, out);
    }
  }
  let weight = capacity - remaining;
  return format!("{}weight {}", out, weight);
}`,
};
function fixture(pageid, revision, items, limits, oracle) {
  const columns = [0, 1, 2, 3].map((i) => items.map((row) => row[i] ?? 1));
  return {
    pageid,
    revision,
    name: 'pack',
    ...solver,
    textLists: [0],
    inputs: limits.map((n) => [...columns, n]),
    expected: limits.map((capacity) => {
      const amounts = oracle(items, capacity);
      const weight = amounts.reduce((sum, n, i) => sum + n * items[i][1], 0);
      return [
        ...items.flatMap(([label], i) =>
          amounts[i] ? [`${label} ${amounts[i]}`] : []
        ),
        `weight ${weight}`,
      ].join('\n');
    }),
  };
}
// Independent oracle expands stock into individual objects and keeps
// the most valuable plan for each attainable exact total weight.
function whole(items, capacity) {
  const reachable = new Map([
    [0, { cost: 0, counts: Array(items.length).fill(0) }],
  ]);
  items.forEach(([, weight, value, available = 1], i) => {
    for (let copy = 0; copy < available; copy++) {
      for (const [mass, { cost, counts }] of [...reachable]) {
        const next = mass + weight;
        if (
          next <= capacity &&
          cost + value > (reachable.get(next)?.cost ?? 0)
        ) {
          const result = counts.slice();
          result[i]++;
          reachable.set(next, { cost: cost + value, counts: result });
        }
      }
    }
  });
  return [...reachable.values()].sort((a, b) => b.cost - a.cost)[0].counts;
}
const single = fixture(
  3787,
  419247,
  [
    ['map', 9, 150],
    ['compass', 13, 35],
    ['water', 153, 200],
    ['sandwich', 50, 160],
    ['glucose', 15, 60],
    ['tin', 68, 45],
    ['banana', 27, 60],
    ['apple', 39, 40],
    ['cheese', 23, 30],
    ['beer', 52, 10],
    ['suntan cream', 11, 70],
    ['camera', 32, 30],
    ['T-shirt', 24, 15],
    ['trousers', 48, 10],
    ['umbrella', 73, 40],
    ['waterproof trousers', 42, 70],
    ['waterproof overclothes', 43, 75],
    ['note-case', 22, 80],
    ['sunglasses', 7, 20],
    ['towel', 18, 12],
    ['socks', 4, 50],
    ['book', 30, 10],
  ],
  [400, 0, 9],
  whole
);
const bounded = fixture(
  3791,
  418661,
  [
    ['map', 9, 150, 1],
    ['compass', 13, 35, 1],
    ['water', 153, 200, 2],
    ['sandwich', 50, 60, 2],
    ['glucose', 15, 60, 2],
    ['tin', 68, 45, 3],
    ['banana', 27, 60, 3],
    ['apple', 39, 40, 3],
    ['cheese', 23, 30, 1],
    ['beer', 52, 10, 3],
    ['suntan cream', 11, 70, 1],
    ['camera', 32, 30, 1],
    ['T-shirt', 24, 15, 2],
    ['trousers', 48, 10, 2],
    ['umbrella', 73, 40, 1],
    ['waterproof trousers', 42, 70, 1],
    ['waterproof overclothes', 43, 75, 1],
    ['note-case', 22, 80, 1],
    ['sunglasses', 7, 20, 1],
    ['towel', 18, 12, 2],
    ['socks', 4, 50, 1],
    ['book', 30, 10, 2],
  ],
  [400, 0, 9],
  whole
);
// Tenths of a kilogram are exact here. A density-ordered optimum cuts
// at most one item, leaving a multiple of 0.1 kg for that final cut.
// Scale all prices by one common denominator to keep comparisons exact.
const cuts = [
  ['beef', 3.8, 36],
  ['pork', 5.4, 43],
  ['ham', 3.6, 90],
  ['greaves', 2.4, 45],
  ['flitch', 4, 30],
  ['brawn', 2.5, 56],
  ['welt', 3.7, 67],
  ['salami', 3, 95],
  ['sausage', 5.9, 98],
];
function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
const scale = cuts.reduce((d, [, kg]) => (d * (10 * kg)) / gcd(d, 10 * kg), 1);
const portions = cuts.map(([name, kg, price]) => [
  `${name} (100 g units)`,
  1,
  (price * scale) / (10 * kg),
  10 * kg,
]);
const continuous = fixture(
  3859,
  418311,
  portions,
  [150, 1, 0],
  (items, capacity) => {
    const counts = Array(items.length).fill(0);
    for (const i of [...items.keys()].sort(
      (a, b) => cuts[b][2] / cuts[b][1] - cuts[a][2] / cuts[a][1]
    )) {
      counts[i] = Math.min(capacity, items[i][3]);
      capacity -= counts[i];
    }
    return counts;
  }
);
export const packingPlans = [single, bounded, continuous];
