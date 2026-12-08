function total(values) {
  let sum = 0.0;
  for (const value of values) {
    sum += value;
  }
  return sum;
}

function first(items) {
  return items[0];
}

const sample = [1.5, 2.5];
const empty = new Array(0).fill(0.0);
const integers = [8, 9];
console.log(total(sample));
console.log(total(empty));
console.log(first(integers));
