// The forms the text of a real takes: the fewest digits that read back as
// the same real, without a point when it is whole and with an exponent when
// it is very large or very small.
function added(left, right) {
  return left + right;
}

function multiplied(left, right) {
  return left * right;
}

function divided(left, right) {
  return left / right;
}

console.log(3.75);
console.log(-40.0);
console.log(98.6);
console.log(100.0);
console.log(0.0);
console.log(-0.0);
console.log(added(0.1, 0.2));
console.log(divided(1.0, 3.0));
console.log(divided(2.0, 3.0));
console.log(multiplied(4.35, 100.0));
console.log(9007199254740992.0);
console.log(1.2345678901234568e20);
console.log(1e21);
console.log(-2.5e25);
console.log(1.7976931348623157e308);
console.log(0.000001);
console.log(0.00000123);
console.log(1e-7);
console.log(-1.5e-7);
console.log(2.2250738585072014e-308);

// The smallest real above zero, halved down to it.
let tiny = 1.0;
for (let step = 0; step < 1074; step++) {
  tiny = tiny / 2.0;
}
console.log(tiny);
console.log(tiny * 3.0);
