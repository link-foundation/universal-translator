function reference() {
  let numerator = 0;
  let denominator = 1;
  const result = [];
  const crossings = [];
  let sum = 0;
  for (let k = 1; crossings.length < 5; k++) {
    sum += 1 / k;
    if (k <= 20) {
      numerator = numerator * k + denominator;
      denominator *= k;
      let a = numerator;
      let b = denominator;
      while (b) {
        [a, b] = [b, a % b];
      }
      numerator /= a;
      denominator /= a;
      result.push(numerator, denominator);
    }
    if (sum > crossings.length + 1) {
      crossings.push(k);
    }
  }
  return [...result, ...crossings];
}

export const harmonicTerms = {
  pageid: 13640,
  revision: 417353,
  expected: reference(),
  js: `let numerator = 0;
let denominator = 1;
for (let i = 1; i <= 20; i++) {
  let common = denominator;
  let divisor = i;
  while (divisor > 0) {
    let residual = common % divisor;
    common = divisor;
    divisor = residual;
  }
  let multiplier = Math.trunc(i / common);
  numerator = numerator * multiplier + Math.trunc(denominator / common);
  denominator *= multiplier;
  let a = numerator;
  let b = denominator;
  while (b > 0) {
    let rem = a % b;
    a = b;
    b = rem;
  }
  numerator = Math.trunc(numerator / a);
  denominator = Math.trunc(denominator / a);
  console.log(numerator);
  console.log(denominator);
}
let n = 0;
let sum = 0;
let boundary = 1000000;
while (boundary <= 5000000) {
  n++;
  sum += Math.trunc(1000000 / n);
  if (sum > boundary) {
    console.log(n);
    boundary += 1000000;
  }
}`,
  python: `scale = 232792560
total = 0
index = 1
while index <= 20:
    step = scale // index
    total = total + step
    left = scale
    right = total
    while right > 0:
        rest = left % right
        left = right
        right = rest
    top = total // left
    bottom = scale // left
    print(top)
    print(bottom)
    index = index + 1
target = 10000000
running = 0
size = 0
while target <= 50000000:
    while running <= target:
        size = size + 1
        term = 10000000 // size
        running = running + term
    print(size)
    target = target + 10000000`,
};
