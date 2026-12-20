let value = 0;
for (let k = 1; k <= 1000; k++) {
  value += 1 / (k * k);
}
export const baselSum = {
  pageid: 977,
  revision: 418122,
  expected: [Math.round(value * 1000000)],
  js: `let total = 0;
for (let k = 1; k <= 1000; k++) {
  const square = k * k;
  const half = Math.trunc(square / 2);
  total += Math.trunc((1000000000 + half) / square);
}
console.log(Math.trunc((total + 500) / 1000));`,
  python: `index = 1000
square = 1000000
total = 0
while index > 0:
    term = 1000000000 // square
    remainder = 1000000000 % square
    twice = remainder * 2
    if square <= twice:
        term = term + 1
    total = total + term
    step = index * 2
    smaller = square - step
    square = smaller + 1
    index = index - 1
rounded = total + 500
result = rounded // 1000
print(result)`,
};
