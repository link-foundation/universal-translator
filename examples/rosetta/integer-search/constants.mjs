export const eulerNumber = {
  pageid: 11917,
  revision: 420227,
  expected: [Math.round(Math.E * 1e6)],
  // Horner form of the exponential series at one, keeping two
  // decimal guard digits beyond the six in the result.
  js: `let value = 100000000;
let divisor = 14;
while (divisor > 0) {
  value = 100000000 + Math.trunc(value / divisor);
  divisor--;
}
console.log(Math.trunc((value + 50) / 100));`,
  // Generate the reciprocal factorials until the first zero term.
  python: `term = 100000000
value = 0
factor = 1
while term > 0:
    value = value + term
    term = term // factor
    factor = factor + 1
rounded = value + 50
answer = rounded // 100
print(answer)`,
};

export const golden = {
  pageid: 18720,
  revision: 418376,
  expected: [
    987,
    610,
    14,
    Math.round((987 / 610 - (1 + Math.sqrt(5)) / 2) * 1e7),
  ],
  // Cross-multiply consecutive rational approximants to test the
  // tolerance. Compare the result to φ using a digit extraction of √5.
  js: `let numerator = 1;
let denominator = 1;
let count = 0;
let difference = 1;
let product = 1;
while (difference * 100000 > product) {
  const next = numerator + denominator;
  difference = next * denominator - numerator * numerator;
  if (difference < 0) {
    difference = 0 - difference;
  }
  product = numerator * denominator;
  denominator = numerator;
  numerator = next;
  count++;
}
console.log(numerator);
console.log(denominator);
console.log(count);
let partial = 0;
let remainder = 5;
for (let place = 0; place < 8; place++) {
  let digit = 9;
  const trial = partial * 20;
  while ((trial + digit) * digit > remainder) {
    digit--;
  }
  remainder -= (trial + digit) * digit;
  partial = partial * 10 + digit;
  if (place < 7) {
    remainder *= 100;
  }
}
const reference = Math.trunc((10000000 + partial + 1) / 2);
const scaled = Math.trunc(numerator * 10000 / denominator);
const fraction = numerator * 10000 % denominator;
const tail = Math.trunc((fraction * 1000 + Math.trunc(denominator / 2)) / denominator);
console.log(scaled * 1000 + tail - reference);`,
  // Adjacent Fibonacci ratios differ by 1/(q_n q_{n−1}). Use a
  // later convergent as the independent reference for the error,
  // and scale the exact rational difference one digit at a time.
  python: `a = 1
b = 1
count = 0
product = 1
while product < 100000:
    product = a * b
    total = a + b
    b = a
    a = total
    count = count + 1
print(a)
print(b)
print(count)
p = a
q = b
while count < 22:
    total = p + q
    q = p
    p = total
    count = count + 1
first = p * b
second = a * q
residue = first - second
divisor = b * q
value = 0
digits = 7
while digits > 0:
    residue = residue * 10
    digit = residue // divisor
    value = value * 10
    value = value + digit
    residue = residue % divisor
    digits = digits - 1
twice = residue * 2
if twice > divisor:
    value = value + 1
error = 0 - value
print(error)`,
};
