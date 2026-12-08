function squares(values, count) {
  let total = 0.0;
  for (let index = 0; index < count; index += 1) {
    const value = values[index];
    total += value * value;
  }
  return total;
}

function first(values) {
  return values[0];
}

const samples = [1.5, -2.25, 4.0];
console.log(squares(samples, 0));
console.log(squares(samples, 1));
console.log(squares(samples, 3));
console.log(squares([1.5, -2.25, 4], 2));
console.log(first([8, -9]));
