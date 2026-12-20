// Results use thousandths. Evaluate exp(t) for t=1,2 in millionths.
// For pi use Machin's identity, keeping the arctangent terms separate.
const value = -2.75;
export const realOperations = {
  pageid: 1200,
  revision: 418103,
  expected: [
    Math.E,
    Math.PI,
    Math.sqrt(2),
    Math.log2(32),
    Math.exp(2),
    Math.abs(value),
    Math.floor(value),
    Math.ceil(value),
    1.5 ** 3,
  ].map((x) => Math.round(x * 1000)),
  js: `let exponential = 0;
for (let t = 1; t <= 2; t++) {
 let term = 1000000;
 let sum = term;
 for (let k = 1; k <= 16; k++) {
  term = Math.trunc(term * t / k);
  sum += term;
 }
 if (t === 1) { console.log(Math.trunc((sum + 500) / 1000)); }
 exponential = sum;
}
let power = 200000;
let angle = 0;
let sign = 1;
for (let odd = 1; odd < 12; odd++) {
 if (odd % 2 === 1) {
 angle += sign * Math.trunc(power / odd);
 sign = 0 - sign;
 power = Math.trunc(power / 25);
 }
}
const pi = 16 * angle - 4 * Math.trunc(1000000 / 239);
console.log(Math.trunc((pi + 500) / 1000));
let root = 20000;
for (let step = 0; step < 6; step++) {
 root = Math.trunc((root + Math.trunc(200000000 / root)) / 2);
}
console.log(Math.trunc((root + 5) / 10));
let argument = 32;
let logarithm = 0;
while (argument > 1) {
 argument = Math.trunc(argument / 2);
 logarithm++;
}
console.log(logarithm * 1000);
console.log(Math.trunc((exponential + 500) / 1000));
const x = 0 - 2750;
let magnitude = x;
if (x < 0) { magnitude = 0 - x; }
console.log(magnitude);
console.log(0 - Math.trunc((magnitude + 999) / 1000) * 1000);
console.log(0 - Math.trunc(magnitude / 1000) * 1000);
let result = 1000;
for (let i = 0; i < 3; i++) { result = Math.trunc(result * 1500 / 1000); }
console.log(result);`,
  python: `exponential = 0
rounded = 0
square = 0
t = 1
while t <= 2:
    sum = 1000000
    k = 16
    while k > 0:
        numerator = sum * t
        term = numerator // k
        sum = 1000000 + term
        k = k - 1
    rounded = sum + 500
    exponential = rounded // 1000
    if t == 1:
        print(exponential)
    t = t + 1
pi = 355056 // 113
print(pi)
low = 10000
high = 20000
gap = high - low
while gap > 1:
    total = low + high
    mid = total // 2
    square = mid * mid
    if square < 200000000:
        low = mid
    if square > 200000000:
        high = mid
    gap = high - low
rounded = low + 5
root = rounded // 10
print(root)
power = 1
logarithm = 0
while power < 32:
    power = power * 2
    logarithm = logarithm + 1000
print(logarithm)
print(exponential)
x = 0 - 2750
absolute = 0 - x
print(absolute)
offset = x + 10000
whole = offset // 1000
integer = whole - 10
floor = integer * 1000
print(floor)
ceiling = floor
if x != floor:
    ceiling = floor + 1000
print(ceiling)
base = 15
square = base * base
cube = base * square
print(cube)`,
};
