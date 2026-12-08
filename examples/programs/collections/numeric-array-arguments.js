function total(values) {
  let sum = 0.0;
  for (const value of values) {
    sum += value;
  }
  if (values.length > 0) {
    sum += values[0];
  }
  return sum;
}

function first(values) {
  return values[0];
}

console.log(total([1.5, 2.25, 4.0]));
console.log(total([3.5]));
console.log(total([]));
console.log(first([8, 9]));
