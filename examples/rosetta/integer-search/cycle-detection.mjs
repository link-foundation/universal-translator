// The oracle remembers each value's first index. Both independent programs
// instead locate the period and entry using Brent's constant-space algorithm.
function observations() {
  const values = [];
  const first = new Map();
  let n = 3;
  while (!first.has(n)) {
    first.set(n, values.length);
    values.push(n);
    n = (n ** 2 + 1) % 255;
  }
  const start = first.get(n);
  const period = values.length - start;
  while (values.length < 40) {
    values.push(values.at(-period));
  }
  return [...values, period, start];
}

// The SQLite integer-flow profile requires closed expressions.
const advance = (name) => `(${name} * ${name} + 1) % 255`;

export const cycleDetection = {
  pageid: 10941,
  revision: 420810,
  expected: observations(),
  js: `const seed = 3;
let item = seed;
for (let i = 0; i < 40; i++) {
  console.log(item);
  item = ${advance('item')};
}
let power = 1;
let length = 1;
let slow = seed;
let fast = ${advance('seed')};
while (slow !== fast) {
  if (length === power) {
    slow = fast;
    power = power * 2;
    length = 0;
  }
  fast = ${advance('fast')};
  length++;
}
console.log(length);
slow = seed;
fast = seed;
for (let step = 0; step < length; step++) {
  fast = ${advance('fast')};
}
let entry = 0;
while (slow !== fast) {
  slow = ${advance('slow')};
  fast = ${advance('fast')};
  entry++;
}
console.log(entry);`,
  python: `seed = 3
cursor = seed
limit = 1
origin = 0
steps = 0
anchor = seed
period = 0
while period == 0:
    if steps < 40:
        print(cursor)
    square = cursor * cursor
    nextvalue = square + 1
    cursor = nextvalue % 255
    steps = steps + 1
    if anchor == cursor:
        period = steps - origin
    if steps == limit:
        anchor = cursor
        origin = steps
        limit = limit * 2
        limit = limit + 1
while steps < 40:
    print(cursor)
    square = cursor * cursor
    nextvalue = square + 1
    cursor = nextvalue % 255
    steps = steps + 1
print(period)
ahead = seed
remaining = period
while remaining > 0:
    square = ahead * ahead
    nextvalue = square + 1
    ahead = nextvalue % 255
    remaining = remaining - 1
behind = seed
index = 0
while ahead != behind:
    square = ahead * ahead
    nextvalue = square + 1
    ahead = nextvalue % 255
    square = behind * behind
    nextvalue = square + 1
    behind = nextvalue % 255
    index = index + 1
print(index)`,
};
