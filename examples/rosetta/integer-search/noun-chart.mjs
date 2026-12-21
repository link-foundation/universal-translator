import { pack, select, lookup } from './packed.mjs';
const grammar = [
  '',
  'a',
  'very',
  'muscular',
  'heavy',
  'tall',
  'orange',
  'book',
  'man',
  'extremely',
];
const examples = [
  ['a book', 1],
  ['a orange orange', 1],
  ['a tall very heavy orange book', 1],
  ['a extremely muscular man', 1],
  ['a muscular man', 0],
  ['a very very orange', 0],
  ['heavy book', 0],
  ['a very heavy', 0],
  ['a orange', 1],
  ['a very heavy orange', 1],
  ['a', 0],
  ['a man book', 0],
];
const tokens = examples.map(([s]) =>
  s.split(' ').map((word) => grammar.indexOf(word))
);
const reverse = tokens.map((row) => pack(row.slice().reverse(), 10));
const forward = tokens.map((row) => pack(row, 10));
// In this CNF grammar Nom is always the right child. Only the CYK
// column ending at the last token can contribute to the start symbol.
// AP spans one or two tokens, so keep two successive Nom cells.
export const nounChart = {
  pageid: 21711,
  revision: 417193,
  expected: examples.map(([, ok]) => ok),
  js: `for (let sample = 0; sample < ${examples.length}; sample++) {
 let packed = 0;
 ${select('sample', reverse)}
 let next = 0;
 let after = 0;
 let right = 0;
 let length = 0;
 while (packed > 9) {
  const token = packed % 10;
  packed = Math.trunc(packed / 10);
  let nominal = 0;
  if (length === 0) {
   if (token > 5) {
    if (token < 9) { nominal = 1; }
   }
  }
  if (token > 3) {
   if (token < 7) {
    if (next === 1) { nominal = 1; }
   }
  }
  let adverb = 0;
  if (token === 2) { adverb = 1; }
  if (token === 9) { adverb = 1; }
  if (adverb === 1) {
   if (right > 2) {
    if (right < 7) { nominal = after; }
   }
  }
  after = next;
  next = nominal;
  right = token;
  length++;
 }
 if (packed !== 1) { next = 0; }
 console.log(next);
}`,
  python: `sample = 0
while sample < ${examples.length}:
    packed = 0
    ${lookup('sample', forward).replaceAll('\n', '\n    ')}
    first = packed % 10
    packed = packed // 10
    ok = 1
    if first != 1:
        ok = 0
    while packed > 9:
        token = packed % 10
        packed = packed // 10
        minimum = 4
        if token == 2:
            minimum = 3
        if token == 9:
            minimum = 3
        if minimum == 3:
            token = packed % 10
            packed = packed // 10
        if token < minimum:
            ok = 0
        if token > 6:
            ok = 0
    if packed < 6:
        ok = 0
    if packed > 8:
        ok = 0
    print(ok)
    sample = sample + 1`,
};
