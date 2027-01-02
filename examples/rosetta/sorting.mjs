// Match Python's lexicographic order for supplementary characters as well.
function compareText(left, right) {
  const a = [...left];
  const b = [...right];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return a[i].codePointAt(0) - b[i].codePointAt(0);
    }
  }
  return a.length - b.length;
}

// Rosetta Code 344. Count code points before comparing lowercase words.
export function compareWords(left, right) {
  const difference = [...right].length - [...left].length;
  return difference || compareText(left.toLowerCase(), right.toLowerCase());
}

// Rosetta Code 2208. The built-in Array.prototype.sort is stable.
// https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.sort
export function byColumn(rows, column) {
  return [...rows].sort((a, b) => compareText(a[column], b[column]));
}

if (import.meta.main) {
  const words = ['Zoo', 'pear', 'ant', 'Apple', 'ANT', 'Plum', 'a'];
  const rows = [
    ['UK', 'London'],
    ['US', 'New York'],
    ['US', 'Birmingham'],
    ['UK', 'Birmingham'],
  ];
  console.log(words.sort(compareWords).join(' '));
  for (const column of [1, 0]) {
    console.log(column === 1 ? 'By city' : 'By country');
    for (const row of byColumn(rows, column)) {
      console.log(row.join(' '));
    }
  }
}
