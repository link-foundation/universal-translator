// A real in every place where a program prints one.
function half(value) {
  return value / 2.0;
}

const whole = -40.0;
let ratio = 98.6;
const count = 3;
console.log(ratio);
console.log(half(7.5));
console.log(`ratio ${ratio} of ${count}`);
console.log(`whole ${whole}`);
console.log(ratio, count);
process.stdout.write(`${ratio}`);
process.stdout.write(' and ');
process.stdout.write(`${half(ratio)}\n`);
while (ratio > 10.0) {
  ratio = half(ratio);
  console.log(`halved to ${ratio}`);
}
if (ratio < whole) {
  console.log(whole);
} else {
  console.log(ratio - whole);
}
