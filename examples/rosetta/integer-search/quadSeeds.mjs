// A fifth expression at exponent zero distinguishes the penta task.
// Both profiles stop at the largest seed with n^4 + n + 1 <= INT32_MAX.
const signedMax = 2147483647;
const bound = Math.floor(Math.sqrt(signedMax));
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
function reference(first) {
  const output = [];
  for (let n = 1; n ** 4 + n + 1 <= signedMax; n++) {
    let valid = true;
    for (let k = 4; k >= first; k--) {
      const value = n ** k + n + 1;
      if (primes.some((p) => p * p <= value && value % p === 0)) {
        valid = false;
        break;
      }
    }
    if (valid) {
      output.push(n);
    }
  }
  return output;
}
function seeds(first) {
  return {
    expected: reference(first),
    js: `let n = 1;
while (n <= 215) {
  let power = ${first === 0 ? '1' : 'n'};
  let valid = 1;
  for (let exponent = ${first}; exponent <= 4; exponent++) {
    if (valid === 1) {
      let term = power + n + 1;
      if (term % 2 === 0) {
        valid = 0;
      }
      let divisor = 3;
      while (divisor * divisor <= term) {
        if (term % divisor === 0) {
          valid = 0;
          term = 0;
        }
        divisor = divisor + 2;
      }
      if (exponent < 4) {
        power = power * n;
      }
    }
  }
  if (valid === 1) {
    console.log(n);
  }
  n++;
}`,
    python: `seed = 1
while seed <= 215:
    exponent = ${first}
    accept = 1
    while exponent <= 4:
        product = 1
        left = exponent
        while left > 0:
            product = product * seed
            left = left - 1
        test = product + seed
        test = test + 1
        d = 2
        upper = test // d
        while d <= upper:
            mod = test % d
            if mod == 0:
                accept = 0
                exponent = 4
                test = 0
            d = d + 2
            if d == 4:
                d = 3
            upper = test // d
        exponent = exponent + 1
    if accept == 1:
        print(seed)
    seed = seed + 1`,
  };
}
export const quadSeeds = { pageid: 14399, revision: 418204, ...seeds(1) };
export const pentaSeeds = { pageid: 14400, revision: 418202, ...seeds(0) };
