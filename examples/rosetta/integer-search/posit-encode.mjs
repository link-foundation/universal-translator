// Within [1,16) the sign and regime are 010, leaving two
// exponent bits and three fraction bits for a positive 8-bit posit.
export const positEncode = {
  pageid: 20084,
  revision: 420874,
  expected: [77],
  js: `const value = 3141593;
let power = 1000000;
let exponent = 0;
while (power * 2 <= value) {
 power *= 2;
 exponent++;
}
let residual = value - power;
let result = 8 + exponent;
for (let i = 0; i < 3; i++) {
 result *= 2;
 residual *= 2;
 if (residual > power - 1) {
  result++;
  residual = residual - power;
 }
}
if (residual * 2 > power) { result++; }
console.log(result);`,
  python: `candidate = 64
best = 0
error = 1000000000
while candidate < 96:
    payload = candidate - 64
    exponent = payload // 8
    tail = payload % 8
    mantissa = tail + 8
    scaled = mantissa * 1000000
    while exponent > 0:
        scaled = scaled * 2
        exponent = exponent - 1
    target = 3141593 * 8
    distance = scaled - target
    if distance < 0:
        distance = 0 - distance
    if distance < error:
        error = distance
        best = candidate
    candidate = candidate + 1
print(best)`,
};
