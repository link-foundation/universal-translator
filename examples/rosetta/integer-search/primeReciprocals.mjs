// Maintain the sum in the reference and the distance from one in
// the JavaScript source. BigInt lets us test the next term's bound.
function reference() {
  let numerator = 0n;
  let denominator = 1n;
  const terms = [];
  while (true) {
    let p = denominator / (denominator - numerator) + 1n;
    if (p > 2147483647n) {
      return terms;
    }
    for (; ; p++) {
      let prime = true;
      for (let i = 2n; i * i <= p; i++) {
        if (p % i === 0n) {
          prime = false;
          break;
        }
      }
      if (prime) {
        break;
      }
    }
    terms.push(Number(p));
    numerator = numerator * p + denominator;
    denominator *= p;
  }
}

export const primeReciprocals = {
  pageid: 18634,
  revision: 418216,
  expected: reference(),
  js: `let gap = 1;
let denominator = 1;
while (gap > 0) {
  let candidate = Math.trunc(denominator / gap) + 1;
  let prime = 0;
  while (prime === 0) {
    prime = 1;
    let d = 2;
    while (d * d <= candidate) {
      if (candidate % d === 0) {
        prime = 0;
      }
      d++;
    }
    if (prime === 0) {
      candidate++;
    }
  }
  console.log(candidate);
  const ceiling = Math.trunc(2147483647 / candidate);
  if (denominator > ceiling) {
    gap = 0;
  }
  if (denominator <= ceiling) {
    gap = gap * candidate - denominator;
    denominator = denominator * candidate;
  }
}`,
  python: `numerator = 0
denominator = 1
more = 1
while more == 1:
    remaining = denominator - numerator
    p = denominator // remaining
    search = 1
    while search > 0:
        p = p + 1
        search = 0
        d = 2
        upper = p // d
        while d <= upper:
            mod = p % d
            if mod == 0:
                search = 1
                d = p
            d = d + 1
            upper = p // d
    print(p)
    bound = 2147483647 // denominator
    if p > bound:
        more = 0
    if more == 1:
        numerator = numerator * p
        numerator = numerator + denominator
        denominator = denominator * p`,
};
