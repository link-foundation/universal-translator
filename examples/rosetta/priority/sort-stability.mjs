import { byColumn } from '../sorting.mjs';
import { withText } from './strings.mjs';

// Rosetta Code 2208 asks for a documented guarantee. JavaScript supplies
// Array.prototype.sort and requires it to be stable (equal keys retain
// their relative order). A successful observation alone cannot prove it.
// https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.sort
const rows = [
  ['UK', 'London'],
  ['US', 'New York'],
  ['US', 'Birmingham'],
  ['UK', 'Birmingham'],
];

// Run the actual built-in here. Each portable program checks whether the
// observed row permutation matches the stable order for the original keys.
function observe(table, column) {
  return [
    table.map((row) => row[column]),
    byColumn(table, column).map((row) => table.indexOf(row)),
  ];
}
const city = observe(rows, 1);
const country = observe(rows, 0);

export const sortStability = withText({
  pageid: 2208,
  revision: 414488,
  name: 'stableorder',
  textLists: [0],
  inputs: [
    city,
    country,
    observe([...rows].reverse(), 1),
    observe([['x'], ['x'], ['x']], 0),
    // Negative controls. Reverse equal cities, reverse equal countries,
    // then break the key order without disturbing the Birmingham pair.
    [city[0], [3, 2, 0, 1]],
    [country[0], [0, 3, 2, 1]],
    [city[0], [0, 2, 3, 1]],
  ],
  expected: [1, 1, 1, 1, 0, 0, 0],
  javascript: `function stableorder(keys, order) {
  for (let i = 1; i < order.length; i++) {
    const left = order[i - 1];
    const right = order[i];
    if (ut_scalar_compare(keys[left], keys[right]) > 0 ||
        (ut_scalar_compare(keys[left], keys[right]) === 0 && left > right)) {
      return 0;
    }
  }
  return 1;
}`,
  python: `def stableorder(labels, indices):
    for pos in range(len(indices)):
        row = indices[pos]
        rank = 0
        for j in range(len(labels)):
            if ut_scalar_compare(labels[j], labels[row]) < 0 or (ut_scalar_compare(labels[j], labels[row]) == 0 and j < row):
                rank += 1
        if rank != pos:
            return 0
    return 1`,
  go: `func stableorder(keys []string, order []int) int {
    for i := len(order) - 1; i > 0; i-- {
        row := order[i]
        prev := order[i - 1]
        if ut_scalar_compare(keys[row], keys[prev]) < 0 {
            return 0
        }
        if keys[row] == keys[prev] && row < prev {
            return 0
        }
    }
    return 1
}`,
  rust: `fn stableorder(keys: Vec<String>, order: Vec<i64>) -> i64 {
    let n = order.len() as i64;
    for i in 0..n {
        let a = order[i as usize];
        for j in 0..i {
            let b = order[j as usize];
            let diff = ut_scalar_compare(&keys[b as usize], &keys[a as usize]);
            if diff > 0 || (diff == 0 && b > a) {
                return 0;
            }
        }
    }
    return 1;
}`,
});
