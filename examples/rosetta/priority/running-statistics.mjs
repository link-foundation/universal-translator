import { fixedDisplay, roots } from './matrix-output.mjs';

const six = fixedDisplay(6);

// Return a new closure for every initialization. Only the closed-over
// vector persists from one call to the next. Its first cell is the result.
const factories = {
  javascript: `function build(period) {
  let memory = seed(period);
  return (value) => {
    memory = step(memory, value);
    return memory[0];
  };
}`,
  python: `def build(period):
    memory = seed(period)
    def feed(value):
        nonlocal memory
        memory = update(memory, value)
        return memory[0]
    return feed`,
  go: `func build(period int) func(float64) float64 {
    memory := seed(period)
    return func(value float64) float64 {
        memory = step(memory, value)
        return memory[0]
    }
}`,
  rust: `fn build(period: i64) -> impl FnMut(f64) -> f64 {
    let mut memory = seed(period);
    return move |value: f64| -> f64 {
        memory = step(memory.clone(), value);
        return memory[0];
    };
}`,
};

const drivers = {
  javascript: `function observe(first, second, left, right) {
    const east = build(first);
    const west = build(second);
    const result = new Array(2 * left.length).fill(0.0);
    for (let i=0;i<left.length;i++) {
        const a = left[i];
        const b = right[i];
        const x = east(a);
        const y = west(b);
        result[2*i]=x;
        result[2*i+1]=y;
    }
    return display(result,2);
}`,
  python: `def observe(n, m, left, right):
    upper = build(n)
    lower = build(m)
    pairs = [0.0] * (len(left) * 2)
    for k in range(len(left)):
        one = left[k]
        two = right[k]
        first = upper(one)
        second = lower(two)
        pairs[k * 2] = first
        pairs[k * 2 + 1] = second
    return display(pairs, 2)`,
  go: `func observe(a int, b int, first []float64, second []float64) string {
    primary := build(a)
    secondary := build(b)
    pairs := make([]float64, len(first)*2)
    for i := 0; i < len(first); i++ {
        left := first[i]
        right := second[i]
        x := primary(left)
        y := secondary(right)
        pairs[i+i] = x
        pairs[i+i+1] = y
    }
    return display(pairs, 2)
}`,
  rust: `fn observe(x: i64, y: i64, a: Vec<f64>, b: Vec<f64>) -> String {
    let mut left = build(x);
    let mut right = build(y);
    let size = a.len() as i64;
    let mut result = vec![0.0; (size * 2) as usize];
    for index in 0..size {
        let v = a[index as usize];
        let w = b[index as usize];
        let one = left(v);
        let two = right(w);
        result[(index*2) as usize] = one;
        result[(index*2+1) as usize] = two;
    }
    return display(result,2);
}`,
};

function programs(helpers, root = false) {
  return Object.fromEntries(
    Object.keys(factories).map((id) => [
      id,
      [
        six[id],
        ...(root ? [roots[id]] : []),
        helpers[id],
        factories[id],
        drivers[id],
      ].join('\n\n'),
    ])
  );
}

const streams = [
  [
    [2, 4, 4, 4, 5, 5, 7, 9],
    [2, 2, 2, 2, 2, 2, 2, 2],
  ],
  [
    [-3.25, 2.5, 0, 9, -7.75, 2],
    [4.5, -1.5, 9.25, 0, -0.5, -1.5],
  ],
  [
    [1000000000.25, 1000000000.5, 1000000000.75],
    [-1, -1, 1],
  ],
  [[0], [3.5]],
];
function mean(values) {
  return values.reduce((total, x) => total + x, 0) / values.length;
}
function check([n, m, a, b], calculate) {
  return a
    .map((_, i) =>
      [calculate(a.slice(0, i + 1), n), calculate(b.slice(0, i + 1), m)]
        .map((x) => x.toFixed(6))
        .join(' ')
    )
    .join('\n');
}

// Use an independent two-pass calculation for every prefix. Each source
// uses Welford's recurrence and divides by the population count.
const populations = streams.map(([a, b]) => [4, 4, a, b]);
export const cumulativeDeviation = {
  pageid: 2257,
  revision: 412733,
  name: 'observe',
  realLists: true,
  inputs: populations,
  expected: populations.map((args) =>
    check(args, (values) => {
      const average = mean(values);
      return Math.sqrt(mean(values.map((v) => (v - average) ** 2)));
    })
  ),
  ...programs(
    {
      javascript: `function seed(size) {
    return new Array(size).fill(0.0);
}
function step(previous,sample) {
    const count = previous[1]+1.0;
    const change = sample-previous[2];
    const average = previous[2]+change/count;
    const sum = previous[3]+change*(sample-average);
    let deviation = 0.0;
    if (sum > 0.0) deviation = root(sum/count);
    return [deviation,count,average,sum];
}`,
      python: `def seed(width):
    return [0.0] * width

def update(saved, number):
    total = saved[3] + 1.0
    delta = number - saved[1]
    center = saved[1] + delta / total
    spread = saved[2] + (number - center) * delta
    result = 0.0
    if spread > 0.0:
        result = square_root(spread / total)
    return [result, center, spread, total]`,
      go: `func seed(fields int) []float64 {
    return make([]float64,fields)
}
func step(stats []float64, point float64) []float64 {
    n := stats[2] + 1.0
    offset := point - stats[3]
    mid := stats[3] + offset/n
    moment := stats[1] + offset*(point-mid)
    sigma := 0.0
    if moment > 0.0 {
        sigma = sqrt(moment/n)
    }
    return []float64{sigma, moment, n, mid}
}`,
      rust: `fn seed(slots: i64) -> Vec<f64> {
    return vec![0.0; slots as usize];
}
fn step(old: Vec<f64>, x: f64) -> Vec<f64> {
    let size = old[1] + 1.0;
    let diff = x - old[3];
    let mean = old[3] + diff / size;
    let m2 = old[2] + (x - mean) * diff;
    let mut sd = 0.0;
    if m2 > 0.0 {
        sd = positive_root(m2 / size);
    }
    return vec![sd, size, m2, mean];
}`,
    },
    true
  ),
};

// Retain the period in the allocated width. Zero-filled unused cells
// contribute nothing to the sum and are excluded from the denominator.
const periods = [
  [3, 1],
  [2, 4],
  [5, 2],
  [1, 8],
];
const windows = streams.map(([a, b], i) => [...periods[i], a, b]);
export const movingAverage = {
  pageid: 2262,
  revision: 415654,
  name: 'observe',
  realLists: true,
  inputs: windows,
  expected: windows.map((args) =>
    check(args, (values, p) => mean(values.slice(-p)))
  ),
  ...programs({
    javascript: `function seed(period) {
    return new Array(period+2).fill(0.0);
}
function step(prev,number) {
    const current = new Array(prev.length).fill(0.0);
    current[2] = number;
    let sum = number;
    let capacity = 1.0;
    for (let k=3;k<prev.length;k++) {
        current[k] = prev[k-1];
        sum += current[k];
        capacity += 1.0;
    }
    let count = prev[1]+1.0;
    if (count > capacity) count = capacity;
    current[1] = count;
    current[0] = sum/count;
    return current;
}`,
    python: `def seed(window):
    return [0.0] * (window + 2)

def update(history, point):
    length = len(history)
    fresh = [0.0] * length
    fresh[length - 1] = point
    total = point
    width = 1.0
    for pos in range(2, length - 1):
        fresh[pos] = history[pos + 1]
        total += fresh[pos]
        width += 1.0
    count = history[1]
    if count < width:
        count += 1.0
    fresh[0] = total / count
    fresh[1] = count
    return fresh`,
    go: `func seed(span int) []float64 {
    return make([]float64,span+2)
}
func step(old []float64, number float64) []float64 {
    shifted := make([]float64,len(old))
    shifted[2] = number
    width := 1.0
    sum := number
    for j := 2; j < len(old)-1; j++ {
        sum += old[j]
        shifted[j+1] = old[j]
        width += 1.0
    }
    used := old[1] + 1.0
    if used > width {
        used = width
    }
    shifted[0] = sum/used
    shifted[1] = used
    return shifted
}`,
    rust: `fn seed(period: i64) -> Vec<f64> {
    return vec![0.0; (period + 2) as usize];
}
fn step(prior: Vec<f64>, item: f64) -> Vec<f64> {
    let end = prior.len() as i64;
    let mut window = vec![0.0; end as usize];
    let mut maximum = 1.0;
    let mut total = item;
    for k in 3..end {
        let kept = prior[k as usize];
        window[(k-1) as usize] = kept;
        total += kept;
        maximum += 1.0;
    }
    window[(end-1) as usize] = item;
    let mut used = prior[1];
    if used < maximum {
        used += 1.0;
    }
    window[1] = used;
    window[0] = total/used;
    return window;
}`,
  }),
};
