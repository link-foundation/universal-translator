import { pack } from './packed.mjs';

const values = [3, 1, 4, 0, 2, 5];
export const callbackArray = {
  pageid: 132,
  revision: 420356,
  expected: values.map((value) => value ** 3),
  js: `function cube(value) {
  return value * value * value;
}
let data = ${pack(values, 10)};
for (let index = 0; index < ${values.length}; index++) {
  console.log(cube(data % 10));
  data = Math.trunc(data / 10);
}`,
  // The sum of n consecutive odd numbers beginning at n² - n + 1.
  python: `data = ${pack(values, 10)}
index = 0
while index < ${values.length}:
    value = data % 10
    data = data // 10
    square = value * value
    start = square - value
    odd = start + 1
    total = 0
    while value > 0:
        total = total + odd
        odd = odd + 2
        value = value - 1
    print(total)
    index = index + 1`,
};

const records = [
  [3, 1],
  [1, 4],
  [2, 5],
  [1, 2],
  [4, 3],
];
const encoded = pack(
  records.map(([key, payload]) => key * 6 + payload),
  36
);
export const orderedRecords = {
  pageid: 527,
  revision: 416039,
  expected: [...records].sort(([x], [y]) => x - y).flat(),
  js: `let records = ${encoded};
for (let limit = 4; limit > 0; limit--) {
  let place = 1;
  for (let index = 0; index < limit; index++) {
    const pair = Math.trunc(records / place);
    const left = pair % 36;
    const right = Math.trunc(pair / 36) % 36;
    if (Math.trunc(left / 6) > Math.trunc(right / 6)) {
      records += (left - right) * 35 * place;
    }
    place *= 36;
  }
}
for (let row = 0; row < 5; row++) {
  const item = records % 36;
  console.log(Math.trunc(item / 6));
  console.log(item % 6);
  records = Math.trunc(records / 36);
}`,
  // Stable counting sort with a scan per key.
  python: `group = 0
while group < 6:
    data = ${encoded}
    index = 0
    while index < 5:
        record = data % 36
        data = data // 36
        key = record // 6
        if key == group:
            payload = record % 6
            print(key)
            print(payload)
        index = index + 1
    group = group + 1`,
};

// Value handles 1, 2 and 3 denote Rocket Skates, yellow and red.
// Handles 4, 5 and 6 denote 1275 cents, 1525 cents and year 1974.
const base = [
  [1, 1],
  [2, 4],
  [3, 2],
];
const updates = [
  [2, 5],
  [3, 3],
  [4, 6],
];
const packedMap = (entries) =>
  pack(
    entries.map(([key, handle]) => 10 * key + handle),
    100
  );
export const mergeMaps = {
  pageid: 12697,
  revision: 420367,
  expected: [1, 1, 2, 1525, 3, 3, 4, 1974],
  js: `let merged = 0;
for (let pass = 0; pass < 2; pass++) {
  let source = ${packedMap(base)};
  if (pass === 1) {
    source = ${packedMap(updates)};
  }
  while (source > 0) {
    const key = Math.trunc(source / 10) % 10;
    const value = source % 10;
    source = Math.trunc(source / 100);
    let place = 1;
    for (let slot = 1; slot < key; slot++) {
      place *= 10;
    }
    const previous = Math.trunc(merged / place) % 10;
    merged += (value - previous) * place;
  }
}
let data = merged;
for (let key = 1; key <= 4; key++) {
  let value = data % 10;
  data = Math.trunc(data / 10);
  if (value === 4) {
    value = 1275;
  }
  if (value === 5) {
    value = 1525;
  }
  if (value === 6) {
    value = 1974;
  }
  if (value > 0) {
    console.log(key);
    console.log(value);
  }
}`,
  // Search the updates first and use the base as a fallback.
  python: `key = 1
while key <= 4:
    found = 0
    phase = 0
    while phase < 2:
        data = ${packedMap(updates)}
        if phase == 1:
            data = ${packedMap(base)}
        while data > 0:
            entry = data % 100
            data = data // 100
            name = entry // 10
            if name == key:
                if found == 0:
                    found = entry % 10
        phase = phase + 1
    if found > 0:
        print(key)
        if found == 4:
            found = 1275
        if found == 5:
            found = 1525
        if found == 6:
            found = 1974
        print(found)
    key = key + 1`,
};
