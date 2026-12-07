function sumSquares(values) {
  let total = 0.0;
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    total += value * value;
  }
  return total;
}

const empty = Array(0).fill(0.0);
const singleton = [-2.5];
const integers = [-3.0, 4.0, -12.0];
const fractions = [1.5, -2.25, 4.0];
const mixed = [-0.5, 0, 3, 2.75, -1.0, 0.125];
console.log(sumSquares(empty));
console.log(sumSquares(singleton));
console.log(sumSquares(integers));
console.log(sumSquares(fractions));
console.log(sumSquares(mixed));
