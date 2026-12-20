// Compare the streaming computations with a two-pass floating-point
// reference over the same centesimal samples.
function measurements() {
  let state = 123;
  const samples = Array.from({ length: 10000 }, () => {
    state = (25173 * state + 13849) % 65536;
    return Math.floor((state * 100) / 65536) / 100;
  });
  const summary = [100, 1000, 10000].flatMap((n) => {
    const values = samples.slice(0, n);
    const mean = values.reduce((sum, x) => sum + x, 0) / n;
    const variance = values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / n;
    return [n, Math.floor(mean * 1000), Math.floor(Math.sqrt(variance) * 1000)];
  });
  const bins = Array(5).fill(0);
  for (const x of samples.slice(0, 100)) {
    bins[Math.floor(5 * x)]++;
  }
  return [...summary, ...bins];
}

export const runningStats = {
  pageid: 7366,
  revision: 420351,
  expected: measurements(),
  js: `function sampleState(value) {
  return (value * 25173 + 13849) % 65536;
}
let state = 123;
let sum = 0;
let squares = 0;
let limit = 100;
let small = 0;
let large = 0;
for (let n = 1; n <= 10000; n++) {
  state = sampleState(state);
  let sample = Math.trunc(state * 100 / 65536);
  let centered = sample - 50;
  sum += sample;
  squares += centered * centered;
  if (n <= 100) {
    let bin = Math.trunc(sample / 20);
    let add = 1;
    for (let j = 0; j < bin % 3; j++) { add *= 1000; }
    if (bin < 3) { small += add; }
    if (bin >= 3) { large += add; }
  }
  if (n === limit) {
    let delta = sum - n * 50;
    let correction = Math.trunc((delta * delta + n - 1) / n);
    let variance = Math.trunc((squares - correction) / Math.trunc(n / 100));
    let root = 0;
    while ((root + 1) * (root + 1) <= variance) { root++; }
    console.log(n);
    console.log(Math.trunc(sum * 10 / n));
    console.log(root);
    limit *= 10;
  }
}
for (let i = 0; i < 5; i++) {
  if (i === 3) { small = large; }
  console.log(small % 1000);
  small = Math.trunc(small / 1000);
}`,
  python: `size = 100
a = 0
b = 0
c = 0
d = 0
e = 0
while size <= 10000:
    state = 123
    total = 0
    moment = 0
    count = 0
    while count < size:
        product = state * 25173
        product = product + 13849
        state = product % 65536
        scaled = state * 100
        x = scaled // 65536
        y = x - 49
        total = total + y
        term = y * y
        moment = moment + term
        if size == 100:
            bucket = x // 20
            if bucket == 0:
                a = a + 1
            if bucket == 1:
                b = b + 1
            if bucket == 2:
                c = c + 1
            if bucket == 3:
                d = d + 1
            if bucket == 4:
                e = e + 1
        count = count + 1
    print(size)
    sum = size * 49
    sum = total + sum
    sum = sum * 10
    mean = sum // size
    print(mean)
    factor = size // 100
    square = total * total
    quotient = square // size
    rest = square % size
    bound = moment - quotient
    if rest > 0:
        bound = bound - 1
    low = 0
    high = 1000
    gap = high - low
    while gap > 1:
        pair = high + low
        middle = pair // 2
        test = middle * middle
        target = test * factor
        if target <= bound:
            low = middle
        if target > bound:
            high = middle
        gap = high - low
    print(low)
    size = size * 10
print(a)
print(b)
print(c)
print(d)
print(e)`,
};
