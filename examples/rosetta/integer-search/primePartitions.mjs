import { select, lookup } from './packed.mjs';
const cases = [
  [99809, 1],
  [18, 2],
  [19, 3],
  [20, 4],
  [2017, 24],
  [22699, 1],
  [22699, 2],
  [22699, 3],
  [22699, 4],
  [40355, 3],
];
const inputs = cases.map(([x, n]) => 100 * x + n);

// Depth-first search in ascending prime order independently verifies
// that the lowest parity-compatible prefix works on every soluble input.
const bound = Math.max(...cases.map(([x]) => x));
const composite = new Uint8Array(bound + 1);
const primes = [];
for (let p = 2; p <= bound; p++) {
  if (!composite[p]) {
    primes.push(p);
    for (let m = p * p; m <= bound; m += p) {
      composite[m] = 1;
    }
  }
}
function partition(x, n, offset = 0) {
  if (n === 1) {
    return x >= primes[offset] && !composite[x] ? [x] : null;
  }
  for (let i = offset; primes[i] * n < x; i++) {
    const p = primes[i];
    if ((x - p) % 2 === (n - 1) % 2) {
      const tail = partition(x - p, n - 1, i + 1);
      if (tail) {
        return [p, ...tail];
      }
    }
  }
  return null;
}
export const primePartitions = {
  pageid: 11599,
  revision: 418590,
  expected: cases.flatMap(([x, n]) => [x, n, ...(partition(x, n) ?? [0])]),
  js: `for (let index = 0; index < 10; index++) {
  let packed = 0;
  ${select('index', inputs).replaceAll('\n', '\n  ')}
  const target = Math.trunc(packed / 100);
  const size = packed % 100;
  console.log(target);
  console.log(size);
  let passes = 1;
  for (let pass = 0; pass < passes; pass++) {
    let rest = target;
    let need = size;
    let candidate = 2;
    if (rest % 2 === need % 2) {
      candidate = 3;
    }
    if (need === 1) {
      candidate = rest;
    }
    while (candidate <= rest) {
      let valid = 1;
      let checks = 1;
      if (need === 2) {
        checks = 2;
        if (candidate * 2 >= rest) {
          checks = 0;
          valid = 0;
          candidate = rest;
        }
      }
      for (let test = 0; test < checks; test++) {
        let term = candidate;
        if (test === 1) {
          term = rest - candidate;
        }
        let d = 2;
        while (d * d <= term) {
          if (term % d === 0) {
            valid = 0;
          }
          d++;
        }
      }
      if (valid === 1) {
        if (pass === 1) {
          console.log(candidate);
        }
        rest = rest - candidate;
        need--;
        if (need === 1) {
          candidate = rest - 1;
        }
      }
      candidate++;
    }
    if (need === 0) {
      passes = 2;
    }
    if (need > 0) {
      const none = 0;
      console.log(none);
    }
  }
}`,
  python: `index = 0
while index < 10:
    packed = 0
    ${lookup('index', inputs).replaceAll('\n', '\n    ')}
    target = packed // 100
    size = packed % 100
    print(target)
    print(size)
    parity = target + size
    parity = parity % 2
    odd = size - parity
    bound = odd + 2
    bound = bound * odd
    first = parity * 2
    bound = bound + first
    if bound > target:
        zero = 0
        print(zero)
    if bound <= target:
        trial = 3 - parity
        total = target
        need = size
        if need == 1:
            trial = target
        while trial <= total:
            nextterm = total - trial
            repeat = 1
            if need == 2:
                repeat = 2
            value = trial
            valid = 1
            while repeat > 0:
                divisor = 2
                square = 4
                while square <= value:
                    remain = value % divisor
                    if remain == 0:
                        valid = 0
                        value = 0
                    divisor = divisor + 1
                    square = divisor * divisor
                value = nextterm
                repeat = repeat - 1
            if need == 2:
                if nextterm <= trial:
                    valid = 0
                    trial = total
            if valid == 1:
                print(trial)
                total = nextterm
                need = need - 1
                if need == 1:
                    print(total)
                    total = 0
            trial = trial + 1
    index = index + 1`,
};
