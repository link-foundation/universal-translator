function utPrintReal(value) {
  return value % 2.0;
}

function printReal(value) {
  console.log(utPrintReal(value));
}

const x = 5.5;
const y = 2.0;
const zero = 0.0;
const missing = zero / zero;

if (x > y && y <= y) {
  console.log(-x + 2.0 - (x * y) / 2.0);
}
if (y === x) {
  console.log('Unequal numbers were equal');
}
if (missing < x || missing <= x) {
  console.log('NaN was ordered');
}
if (missing > x || missing >= x) {
  console.log('NaN was ordered');
}
if (missing === missing) {
  console.log('NaN was equal');
}
if (missing !== missing && missing !== x) {
  console.log(missing);
}
printReal(x);
printReal(-x);
console.log(-y % y);
console.log(1.0 / zero);
console.log(-1.0 / zero);
