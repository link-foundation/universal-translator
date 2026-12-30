import { pack, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

// Each input range is one integer. Bias coordinates by 60
// tenths and store both endpoints in base 161. Do not normalize here.
const ranges = [
  [[11, 22]],
  [
    [61, 72],
    [72, 83],
  ],
  [
    [40, 30],
    [20, 10],
  ],
  [
    [40, 30],
    [20, 10],
    [-10, -20],
    [39, 100],
  ],
  [
    [10, 30],
    [-60, -10],
    [-40, -50],
    [80, 20],
    [-60, -60],
  ],
];
const words = ranges.map((row) => row.map(([a, b]) => (a + 60) * 161 + b + 60));
const sizes = pack(
  ranges.map((row) => row.length),
  10
);
const data = words.flat();
export const intervals = {
  pageid: 12227,
  revision: 418350,
  expected: [
    11, 22, 61, 83, 10, 20, 30, 40, -20, -10, 10, 20, 30, 100, -60, -10, 10, 80,
  ],
  // Start at the smallest uncovered bound. Extend the component until
  // even the intervals visited before its last extension cannot grow it.
  js: `let sizes = ${sizes};
let start = 0;
while (sizes > 0) {
  const stop = start + sizes % 10;
  let previous = 0 - 1;
  while (previous < 161) {
    let low = 161;
    let high = 161;
    let changed = 1;
    while (changed === 1) {
      changed = 0;
      for (let index = start; index < stop; index++) {
        let packed = 0;
${indent(select('index', data), 4)}
        let left = Math.trunc(packed / 161);
        let right = packed % 161;
        if (right < left) {
          const swap = right;
          right = left;
          left = swap;
        }
        if (left > previous) {
          if (left < low) {
            low = left;
            high = right;
            changed = 1;
          }
          if (left <= high && right > high) {
            high = right;
            changed = 1;
          }
        }
      }
    }
    if (low < 161) {
      console.log(low - 60);
      console.log(high - 60);
    }
    previous = high;
  }
  start = stop;
  sizes = Math.trunc(sizes / 10);
}`,
  // Sweep distinct endpoints. Count intervals meeting each endpoint
  // from the left and the right to detect component starts and ends.
  python: `sizes = ${sizes}
start = 0
while sizes > 0:
    count = sizes % 10
    stop = start + count
    sentinel = 0 - 1
    point = sentinel
    while point < 161:
        following = 161
        before = 0
        after = 0
        index = start
        while index < stop:
${indent(lookup('index', data), 3)}
            low = packed % 161
            high = packed // 161
            if high < low:
                temp = high
                high = low
                low = temp
            if low > point:
                if low < following:
                    following = low
            if high > point:
                if high < following:
                    following = high
            if low < point:
                if point <= high:
                    before = 1
            if low <= point:
                if point < high:
                    after = 1
            index = index + 1
        if point != sentinel:
            value = point - 60
            if before == 0:
                print(value)
            if after == 0:
                print(value)
        point = following
    sizes = sizes // 10
    start = stop`,
};

const universe = 'ABCDFGHIK';
const sets = [
  ['AB', 'CD'],
  ['AB', 'BD'],
  ['AB', 'CD', 'DB'],
  ['HIK', 'AB', 'CD', 'DB', 'FGH'],
];
const setSizes = pack(
  sets.map((row) => row.length),
  10
);
const encode = (s) => [...s].map((c) => universe.indexOf(c));
const masks = sets.flat().map((s) => encode(s).reduce((m, i) => m + 2 ** i, 0));
const members = sets.flat().map((s) =>
  pack(
    encode(s).map((i) => i + 1),
    10
  )
);
export const consolidation = {
  pageid: 8696,
  narrowRocqState: true,
  revision: 418347,
  expected: [3, 12, 11, 15, 15, 496],
  // Scan all input sets until no more members are reachable from the
  // current seed. The first member encountered names the component.
  js: `let sizes = ${setSizes};
let start = 0;
while (sizes > 0) {
  const stop = start + sizes % 10;
  let visited = 0;
  for (let seed = 1; seed < 512; seed *= 2) {
    if (Math.trunc(visited / seed) % 2 === 0) {
      let component = seed;
      let changed = 1;
      let found = 0;
      while (changed === 1) {
        changed = 0;
        for (let index = start; index < stop; index++) {
          let packed = 0;
${indent(select('index', masks), 5)}
          let missing = 0;
          let shared = 0;
          for (let bit = 1; bit <= packed; bit *= 2) {
            if (Math.trunc(packed / bit) % 2 === 1) {
              if (Math.trunc(component / bit) % 2 === 1) {
                shared = 1;
              } else {
                missing += bit;
              }
            }
          }
          if (shared === 1) {
            found = 1;
            if (missing > 0) {
              component += missing;
              changed = 1;
            }
          }
        }
      }
      if (found === 1) {
        console.log(component);
        visited += component;
      }
    }
  }
  start = stop;
  sizes = Math.trunc(sizes / 10);
}`,
  // Connect each additional letter to the first one in its set. A label
  // table holds the smallest member of every component. Zero means absent.
  python: `sizes = ${setSizes}
index = 0
while sizes > 0:
    left = sizes % 10
    labels = 0
    while left > 0:
${indent(lookup('index', members), 2)}
        root = 0
        while packed > 0:
            item = packed % 10
            packed = packed // 10
            scale = 1
            step = 1
            while step < item:
                scale = scale * 10
                step = step + 1
            shifted = labels // scale
            label = shifted % 10
            if label == 0:
                label = item
                added = scale * item
                labels = labels + added
            if root == 0:
                root = label
            if label < root:
                temp = root
                root = label
                label = temp
            if label != root:
                position = 1
                rest = labels
                while rest > 0:
                    current = rest % 10
                    if current == label:
                        diff = label - root
                        delta = diff * position
                        labels = labels - delta
                    rest = rest // 10
                    position = position * 10
        index = index + 1
        left = left - 1
    key = 1
    while key <= 9:
        rest = labels
        mask = 0
        bit = 1
        while rest > 0:
            value = rest % 10
            if value == key:
                mask = mask + bit
            bit = bit * 2
            rest = rest // 10
        if mask > 0:
            print(mask)
        key = key + 1
    sizes = sizes // 10`,
};
