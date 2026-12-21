function update(values) {
  if (values.length === 0) {
    return 0.0;
  }
  return values[values.length - 1];
}

function forward(values) {
  return update(values);
}

function longer(left, right) {
  return left.length - right.length;
}

const samples = [1.5, 2.25];
const empty = Array(0).fill(0.0);
console.log(forward(samples));
console.log(samples[0]);
console.log(update([4.0]));
console.log(forward([]));
console.log(longer([2, 3], [4]));
console.log(forward(empty));
console.log(empty.length);
