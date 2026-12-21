function total(steps, value) {
  while (steps > 0) {
    if (value === 1) {
      value = 5 % (steps - 1);
    } else {
      value = value + steps;
    }
    steps = steps - 1;
  }
  return Math.abs(value);
}

console.log(total(1, 2));
console.log(total(2, 1));
console.log(total(0, -11));
