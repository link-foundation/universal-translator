import { pack } from './packed.mjs';

const values = [7, 0, 9, 5, 0, 7];

export const collection = {
  pageid: 128,
  revision: 419930,
  expected: [values.length, ...values],
  js: `let input = ${pack(values, 10)};
let items = 0;
let place = 1;
let count = 0;
while (input > 0) {
  items += (input % 10) * place;
  count++;
  place *= 10;
  input = Math.trunc(input / 10);
}
console.log(count);
for (let index = 0; index < count; index++) {
  console.log(items % 10);
  items = Math.trunc(items / 10);
}`,
  python: `input = ${pack(values, 10)}
items = 0
count = 0
place = 1
while input > 0:
    digit = input % 10
    input = input // 10
    items = items * 10
    items = items + digit
    place = place * 10
    count = count + 1
print(count)
while place > 1:
    place = place // 10
    value = items // place
    print(value)
    items = items % place`,
};

// Direct addressing gives each key from 0 to 7 a unique bucket.
// Reserve zero for unused entries by storing each value plus one.
function dictionary(pageid, revision, keys, data, iterate = false) {
  const entries = [...new Map(keys.map((key, i) => [key, data[i]]))].sort(
    ([a], [b]) => a - b
  );
  const expected = entries.flat();
  if (iterate) {
    expected.push(
      ...entries.map(([key]) => key),
      ...entries.map(([, value]) => value)
    );
  }
  const passes = iterate ? 3 : 1;
  const js = `let keys = ${pack(keys, 10)};
let values = ${pack(data, 10)};
let table = 0;
for (let index = 0; index < ${keys.length}; index++) {
  const key = keys % 10;
  keys = Math.trunc(keys / 10);
  const value = values % 10;
  values = Math.trunc(values / 10);
  let place = 1;
  for (let i = 0; i < key; i++) {
    place *= 10;
  }
  const old = Math.trunc(table / place) % 10;
  table += (value + 1 - old) * place;
}
for (let pass = 0; pass < ${passes}; pass++) {
  let buckets = table;
  for (let address = 0; address < 8; address++) {
    const entry = buckets % 10;
    buckets = Math.trunc(buckets / 10);
    if (entry > 0) {
      if (pass !== 2) {
        console.log(address);
      }
      if (pass !== 1) {
        console.log(entry - 1);
      }
    }
  }
}`;
  // An association list stores both key and value in each base-100
  // entry. Scan newest first to resolve repeated keys.
  const python = `keys = ${pack(keys, 10)}
values = ${pack(data, 10)}
pairs = 0
index = 0
while index < ${keys.length}:
    name = keys % 10
    keys = keys // 10
    datum = values % 10
    values = values // 10
    code = name + 1
    entry = code * 10
    entry = entry + datum
    pairs = pairs * 100
    pairs = pairs + entry
    index = index + 1
phase = 0
while phase < ${passes}:
    key = 0
    while key < 8:
        scan = pairs
        while scan > 0:
            rest = scan // 10
            field = rest % 10
            address = field - 1
            if address == key:
                value = scan % 10
                if phase != 2:
                    print(key)
                if phase != 1:
                    print(value)
                scan = 0
            scan = scan // 100
        key = key + 1
    phase = phase + 1`;
  return { pageid, revision, js, python, expected };
}
export const hashArrays = dictionary(130, 418070, [7, 0, 3, 1], [4, 2, 0, 4]);
export const createMap = dictionary(144, 420493, [2, 6, 0, 2], [5, 4, 0, 8]);
export const iterateMap = dictionary(
  2457,
  420492,
  [6, 2, 7, 0],
  [4, 0, 3, 1],
  true
);
