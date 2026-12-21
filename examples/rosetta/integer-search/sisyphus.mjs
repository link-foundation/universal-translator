// Use a sieve only in the reference. The translated streams advance
// their prime cursor whenever an odd term consumes the next prime.
function reference() {
  const composite = new Set();
  const result = [];
  let value = 1;
  let prime = 1;
  for (let n = 1; n <= 10000; n++) {
    if (n <= 100) {
      result.push(value);
    }
    if (n === 1000 || n === 10000) {
      result.push(n, value, prime);
    }
    if (value % 2 === 0) {
      value /= 2;
      continue;
    }
    do {
      prime++;
    } while (composite.has(prime));
    for (let k = prime * prime; k <= 32000; k += prime) {
      composite.add(k);
    }
    value += prime;
  }
  return result;
}
export const sisyphus = {
  pageid: 18741,
  revision: 417627,
  expected: reference(),
  js: `let value = 1;
let prime = 1;
let step = 2;
let milestone = 1000;
for (let index = 1; index <= 10000; index++) {
  if (index <= 100) { console.log(value); }
  if (index === milestone) {
    console.log(index);
    console.log(value);
    console.log(prime);
    milestone *= 10;
  }
  let odd = value % 2;
  if (odd === 0) { value = Math.trunc(value / 2); }
  if (odd === 1) {
    let candidate = prime + 1;
    if (prime === 3) { candidate = 5; }
    if (prime > 3) {
      let found = 0;
      while (found === 0) {
        candidate = prime + step;
        step = 6 - step;
        prime = candidate;
        found = 1;
        let d = 5;
        while (d * d <= candidate) {
          if (candidate % d === 0) { found = 0; d = candidate + 1; }
          if (candidate % (d + 2) === 0) { found = 0; d = candidate + 1; }
          d += 6;
        }
      }
    }
    prime = candidate;
    value += prime;
  }
}`,
  python: `term = 1
prime = 1
position = 1
milestone = 1000
while position <= 10000:
    if position <= 100:
        print(term)
    if position == milestone:
        print(position)
        print(term)
        print(prime)
        milestone = milestone * 10
    parity = term % 2
    if parity == 0:
        term = term // 2
    if parity == 1:
        candidate = prime + 1
        if prime > 2:
            candidate = prime
            searching = 1
            while searching == 1:
                candidate = candidate + 2
                third = candidate % 3
                if third != 0:
                    searching = 0
                    left = 5
                    square = 25
                    while square <= candidate:
                        first = candidate % left
                        right = left + 2
                        second = candidate % right
                        product = first * second
                        if product == 0:
                            searching = 1
                            left = candidate
                        left = left + 6
                        square = left * left
        prime = candidate
        term = term + prime
    position = position + 1`,
};
