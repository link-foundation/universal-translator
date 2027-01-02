import { input } from './text-rows.mjs';

// Use the same Unicode input representation as the text tasks.
// A two-digit numerator, conflicting valid choices, and a natural halt.
const program = input('15/2 7/5 ');

export const fractran = {
  pageid: 9886,
  revision: 418343,
  expected: [8, 60, 450, 3375, 4725, 6615, 9261],
  js: `const limit = 12;
let state = 8;
console.log(state);
let step = 0;
while (step < limit) {
  let numerator = 0;
  let digits = 0;
  let next = 0;
  for (let pos = 0; pos < ${program.size}; pos++) {
${program.js(2)}
    if (packed >= 48) {
      digits = digits * 10 + packed - 48;
    }
    if (packed === 47) {
      numerator = digits;
      digits = 0;
    }
    if (packed === 32) {
      let product = state * numerator;
      if (product % digits === 0 && next === 0) {
        next = Math.trunc(product / digits);
      }
      digits = 0;
    }
  }
  if (next === 0) {
    break;
  }
  state = next;
  console.log(state);
  step++;
}`,
  // Parse once, placing the first numerator and denominator in the
  // low base-100 cells. Restart the scan on every successful step.
  python: `limit = 12
pos = 0
tops = 0
bottoms = 0
place = 1
value = 0
while pos < ${program.size}:
${program.py(1)}
    if packed > 47:
        digit = packed - 48
        value = value * 10
        value = value + digit
    if packed == 47:
        term = value * place
        tops = tops + term
        value = 0
    if packed == 32:
        term = value * place
        bottoms = bottoms + term
        place = place * 100
        value = 0
    pos = pos + 1
state = 8
print(state)
while limit > 0:
    a = tops
    b = bottoms
    found = 0
    while a > 0:
        numerator = a % 100
        denominator = b % 100
        product = numerator * state
        residue = product % denominator
        a = a // 100
        b = b // 100
        if residue == 0:
            found = product // denominator
            a = 0
    limit = limit - 1
    if found == 0:
        limit = 0
    if found > 0:
        state = found
        print(state)`,
};
