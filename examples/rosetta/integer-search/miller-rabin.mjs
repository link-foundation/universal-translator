import { select, lookup } from './packed.mjs';

const samples = [3, 17, 25, 97, 341, 561, 1105, 1729, 2047, 8191];

// Repeatable draws make the same probabilistic test reproducible.
// Include Carmichael numbers and 2047, a strong pseudoprime to base 2.
export const millerRabin = {
  pageid: 2006,
  revision: 418938,
  expected: [1, 1, 0, 1, 0, 0, 0, 0, 0, 1],
  js: `function probable(n, rounds) {
  let odd = n - 1;
  let depth = 0;
  while (odd % 2 === 0) {
    odd = Math.trunc(odd / 2);
    depth++;
  }
  let seed = 71;
  for (let i = 0; i < rounds; i++) {
    seed = seed * 75 % 65537;
    let base = 2 + seed % (n - 2);
    let bits = odd;
    let x = 1;
    while (bits > 0) {
      if (bits % 2 === 1) {
        x = x * base % n;
      }
      base = base * base % n;
      bits = Math.trunc(bits / 2);
    }
    if (x !== 1) {
      let j = 1;
      while (j < depth && x !== n - 1) {
        x = x * x % n;
        j++;
      }
      if (x !== n - 1) {
        return 0;
      }
    }
  }
  return 1;
}
for (let index = 0; index < ${samples.length}; index++) {
  let packed = 0;
${select('index', samples).replace(/^/gmu, '  ')}
  console.log(probable(packed, 5));
}`,
  python: `index = 0
while index < ${samples.length}:
    packed = 0
${lookup('index', samples).replace(/^/gmu, '    ')}
    target = packed - 1
    span = packed - 2
    odd = target
    parity = odd % 2
    while parity == 0:
        odd = odd // 2
        parity = odd % 2
    seed = 19
    rounds = 5
    probable = 1
    while rounds > 0:
        product = seed * 16807
        seed = product % 65537
        offset = seed % span
        base = offset + 2
        mask = 1
        while mask < odd:
            mask = mask * 2
        x = 1
        while mask > 0:
            product = x * x
            x = product % packed
            prefix = odd // mask
            bit = prefix % 2
            if bit == 1:
                product = x * base
                x = product % packed
            mask = mask // 2
        passed = 0
        if x == 1:
            passed = 1
        exponent = odd
        while exponent < target:
            if x == target:
                passed = 1
            product = x * x
            x = product % packed
            exponent = exponent * 2
        rounds = rounds - 1
        if passed == 0:
            probable = 0
            rounds = 0
    print(probable)
    index = index + 1`,
};
