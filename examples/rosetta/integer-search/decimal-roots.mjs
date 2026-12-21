import { sequence } from './primes.mjs';

function complements() {
  let prefixes = [''];
  const terms = [];
  while (terms.length < 5000) {
    for (const center of ['', '5']) {
      for (const prefix of prefixes) {
        if (prefix || center) {
          const suffix = [...prefix].reverse().map((d) => 10 - Number(d));
          terms.push(Number(prefix + center + suffix.join('')));
        }
      }
    }
    prefixes = prefixes.flatMap((p) => sequence(9).map((d) => p + d));
  }
  return [...terms.slice(0, 50), terms[499], terms[4999]];
}

export const upsideDown = {
  pageid: 18436,
  revision: 417709,
  expected: complements(),
  // Grow decimal prefixes, rejecting those that contain a zero.
  js: `let count = 0;
let start = 0;
let end = 1;
while (count < 5000) {
  for (let odd = 0; odd <= 1; odd++) {
    for (let prefix = start; prefix < end; prefix++) {
      let value = prefix;
      if (odd === 1) {
        value = value * 10 + 5;
      }
      let rest = prefix;
      let valid = 1;
      while (rest > 0) {
        const digit = rest % 10;
        if (digit === 0) {
          valid = 0;
        }
        value = value * 10 + (10 - digit);
        rest = Math.trunc(rest / 10);
      }
      if (valid === 1 && value > 0) {
        count++;
        if (count <= 50 || count === 500 || count === 5000) {
          console.log(value);
        }
      }
    }
  }
  start = end;
  end *= 10;
}`,
  // Unrank directly. A prefix of width k gives 9^k values per length.
  python: `rank = 1
while rank <= 5000:
    index = rank - 1
    size = 1
    odd = 1
    while size <= index:
        index = index - size
        if odd == 1:
            size = size * 9
        odd = 1 - odd
    value = odd * 5
    place = 1
    if odd == 1:
        place = 10
    while size > 1:
        digit = index % 9
        digit = digit + 1
        left = digit * place
        value = value + left
        value = value * 10
        right = 10 - digit
        value = value + right
        index = index // 9
        size = size // 9
        place = place * 100
    print(value)
    rank = rank + 1
    if rank == 51:
        rank = 500
    if rank == 501:
        rank = 5000`,
};

function divisible() {
  const product = (n) => [...String(n)].reduce((acc, d) => acc * Number(d), 1);
  const sum = (n) => [...String(n)].reduce((acc, d) => acc + Number(d), 0);
  function root(n, reduce) {
    return n < 10 ? n : root(reduce(n), reduce);
  }
  const terms = [];
  for (let n = 1; terms.length < 50; n++) {
    if ([sum, product].every((f) => n % f(n) === 0 && n % root(n, f) === 0)) {
      terms.push(n);
    }
  }
  return terms;
}

export const dividuus = {
  pageid: 21332,
  revision: 420815,
  expected: divisible(),
  js: `let count = 0;
let n = 1;
while (count < 50) {
  let total = 0;
  let product = 1;
  let rest = n;
  while (rest > 0) {
    const digit = rest % 10;
    total += digit;
    product *= digit;
    rest = Math.trunc(rest / 10);
  }
  if (product > 0 && n % total === 0) {
    if (n % product === 0) {
      while (total > 9) {
        rest = total;
        total = 0;
        while (rest > 0) {
          total += rest % 10;
          rest = Math.trunc(rest / 10);
        }
      }
      while (product > 9) {
        rest = product;
        product = 1;
        while (rest > 0) {
          product *= rest % 10;
          rest = Math.trunc(rest / 10);
        }
      }
      if (product > 0) {
        if (n % total === 0 && n % product === 0) {
          console.log(n);
          count++;
        }
      }
    }
  }
  n++;
}`,
  python: `n = 1
left = 50
while left > 0:
    previous = n - 1
    residue = previous % 9
    root = residue + 1
    test = n % root
    if test == 0:
        rest = n
        total = 0
        product = 1
        while rest > 0:
            digit = rest % 10
            total = total + digit
            product = product * digit
            rest = rest // 10
        if product > 0:
            test = n % product
            if test == 0:
                test = n % total
                if test == 0:
                    while product > 9:
                        rest = product
                        product = 1
                        while rest > 0:
                            digit = rest % 10
                            product = product * digit
                            rest = rest // 10
                    if product > 0:
                        test = n % product
                        if test == 0:
                            print(n)
                            left = left - 1
    n = n + 1`,
};
