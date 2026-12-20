// Mark the whole range independently. Overwriting smaller prime divisors
// in order leaves the largest surviving one for each integer.
function reference() {
  const largest = new Int32Array(200001);
  const excluded = new Set();
  largest[1] = 1;
  for (let p = 2; p < largest.length; p++) {
    if (largest[p] === 0) {
      for (let k = p; k < largest.length; k += p) {
        largest[k] = p;
      }
      const cube = p * p * p;
      for (let k = cube; k < largest.length; k += cube) {
        excluded.add(k);
      }
    }
  }
  const terms = largest.filter((_, k) => k > 0 && !excluded.has(k));
  return [...terms.slice(0, 100), terms[999], terms[9999], terms[99999]];
}

export const cubefree = {
  pageid: 20325,
  revision: 417346,
  expected: reference(),
  js: `let rank = 1;
while (rank <= 100000) {
  let low = rank;
  let high = rank * 2;
  while (low < high) {
    const middle = Math.trunc((low + high) / 2);
    let count = middle;
    let d = 2;
    while (d * d * d <= middle) {
      let sign = 1;
      let rest = d;
      let k = 2;
      while (k * k <= rest) {
        if (rest % k === 0) {
          sign = 0 - sign;
          rest = Math.trunc(rest / k);
          if (rest % k === 0) {
            sign = 0;
            rest = 1;
          }
        }
        k++;
      }
      if (rest > 1) {
        sign = 0 - sign;
      }
      count = count + sign * Math.trunc(middle / (d * d * d));
      d++;
    }
    if (count < rank) {
      low = middle + 1;
    }
    if (count >= rank) {
      high = middle;
    }
  }
  let greatest = 1;
  let factor = 2;
  while (factor * factor <= low) {
    while (low % factor === 0) {
      greatest = factor;
      low = Math.trunc(low / factor);
    }
    factor++;
  }
  if (low > 1) {
    greatest = low;
  }
  console.log(greatest);
  if (rank >= 100) {
    rank = rank * 10;
  }
  if (rank < 100) {
    rank++;
  }
}`,
  python: `index = 1
while index <= 100000:
    value = index
    shortfall = 1
    while shortfall > 0:
        terms = value
        d = 2
        cube = 8
        while cube <= value:
            number = d
            sign = 1
            base = 2
            square = 4
            while square <= number:
                repeated = number % square
                if repeated == 0:
                    sign = 0
                    number = 1
                rem = number % base
                if rem == 0:
                    number = number // base
                    sign = 0 - sign
                base = base + 1
                square = base * base
            if number > 1:
                sign = 0 - sign
            multiple = value // cube
            delta = multiple * sign
            terms = terms + delta
            d = d + 1
            cube = d * d
            cube = cube * d
        shortfall = index - terms
        value = value + shortfall
    best = 1
    trial = 2
    bound = 4
    while bound <= value:
        remainder = value % trial
        if remainder == 0:
            best = trial
            value = value // trial
        if remainder > 0:
            trial = trial + 1
            bound = trial * trial
    if value > 1:
        best = value
    print(best)
    if index > 99:
        index = index * 10
    if index < 100:
        index = index + 1`,
};
