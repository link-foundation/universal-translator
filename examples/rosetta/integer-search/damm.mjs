import { lookup, pack, select } from './packed.mjs';
import { indent, sequence } from './primes.mjs';

// The decimal quasigroup used in Rosetta Code revision 417225. A diagonal
// zero makes the final state before the check digit the required check digit.
const table = [
  '0317598642',
  '7092154863',
  '4206871359',
  '1750983426',
  '6123045978',
  '3674209581',
  '5869720134',
  '8945362017',
  '9438617205',
  '2581436790',
].map((row) => Array.from(row, Number));
const inverse = sequence(10, 0).map((digit) =>
  sequence(10, 0).map((next) => table.findIndex((row) => row[digit] === next))
);
// Split every row in halves so each lookup fits a signed 32-bit word.
const halves = (rows) =>
  rows.flatMap((row) => [pack(row.slice(0, 5), 10), pack(row.slice(5), 10)]);
const inputs = [5724, 5727, 5274, 7524, 5742, 112946, 112947, 1000, 0];

export const damm = {
  pageid: 11653,
  revision: 417225,
  expected: inputs.map((n) => {
    const digits = Array.from(String(n), Number);
    const check = digits.pop();
    return Number(
      digits.reduce((state, digit) => table[state][digit], 0) === check
    );
  }),
  // Run the transition table forward, including the final check digit.
  js: `for (let sample = 0; sample < ${inputs.length}; sample++) {
  let packed = 0;
${select('sample', inputs).replace(/^/gmu, '  ')}
  const number = packed;
  let place = 1;
  while (place * 10 <= number) {
    place *= 10;
  }
  let state = 0;
  while (place > 0) {
    const digit = Math.trunc(number / place) % 10;
    const slot = state * 2 + Math.trunc(digit / 5);
${select('slot', halves(table)).replace(/^/gmu, '    ')}
    let steps = digit % 5;
    while (steps > 0) {
      packed = Math.trunc(packed / 10);
      steps--;
    }
    state = packed % 10;
    place = Math.trunc(place / 10);
  }
  let valid = 0;
  if (state === 0) {
    valid = 1;
  }
  console.log(valid);
}`,
  // Work backwards from the only accepting state. Each column is a
  // permutation, so the preceding state is uniquely determined.
  python: `sample = 0
while sample < ${inputs.length}:
    packed = 0
${indent(lookup('sample', inputs))}
    remaining = packed
    state = 0
    more = 1
    while more == 1:
        digit = remaining % 10
        remaining = remaining // 10
        slot = digit * 2
        half = state // 5
        slot = slot + half
${indent(lookup('slot', halves(inverse)), 2)}
        steps = state % 5
        while steps > 0:
            packed = packed // 10
            steps = steps - 1
        state = packed % 10
        if remaining == 0:
            more = 0
    valid = 0
    if state == 0:
        valid = 1
    print(valid)
    sample = sample + 1`,
};
