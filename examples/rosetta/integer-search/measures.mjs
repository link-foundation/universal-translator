import { select } from './packed.mjs';

const units = [4445, 71120, 213360, 106680000, 100000, 1000, 100000000];
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const expected = [];
for (const [i, from] of units.entries()) {
  for (const to of units) {
    if (from !== to) {
      const amount = (i + 1) * from;
      const divisor = gcd(amount, to);
      expected.push(amount / divisor, to / divisor);
    }
  }
}

export const lengthUnits = {
  pageid: 9180,
  revision: 418317,
  expected,
  js: `for (let source = 0; source < 7; source++) {
  let packed = 0;
  ${select('source', units).replaceAll('\n', '\n  ')}
  const value = source + 1;
  const length = value * packed;
  for (let target = 0; target < 7; target++) {
    if (source - target !== 0) {
      ${select('target', units).replaceAll('\n', '\n      ')}
      let a = length;
      let b = packed;
      while (b > 0) {
        const rest = a % b;
        a = b;
        b = rest;
      }
      console.log(Math.trunc(length / a));
      console.log(Math.trunc(packed / a));
    }
  }
}`,
  python: `source = 0
while source < 7:
    target = 0
    while target < 7:
        if source != target:
            unit = source
            length = 0
            scale = 0
            step = 0
            while step < 2:
                scale = 889
                if unit > 0:
                    scale = scale * 16
                if unit > 1:
                    scale = scale * 3
                if unit == 3:
                    scale = scale * 500
                if unit > 3:
                    scale = 20000
                if unit == 5:
                    scale = scale // 100
                if unit == 6:
                    scale = scale * 1000
                if step == 0:
                    value = source + 1
                    length = value * scale
                unit = target
                step = step + 1
            top = length
            bottom = scale
            factor = 2
            while factor <= 127:
                a = top % factor
                b = bottom % factor
                rest = a + b
                if rest == 0:
                    top = top // factor
                    bottom = bottom // factor
                if rest > 0:
                    factor = factor + 1
                    if factor == 8:
                        factor = 127
            print(top)
            print(bottom)
        target = target + 1
    source = source + 1`,
};
