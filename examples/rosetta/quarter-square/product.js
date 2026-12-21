function product(table, first, second) {
  let gap = first - second;
  if (gap < 0) {
    gap = second - first;
  }
  return table[first + second] - table[gap];
}

const quarters = new Array(511).fill(0);
for (let index = 2; index < 511; index += 1) {
  quarters[index] = quarters[index - 2] + index - 1;
}
for (let trial = 0; trial < 10; trial += 1) {
  const left = Math.floor(Math.random() * 256);
  const right = Math.floor(Math.random() * 256);
  const lookup = product(quarters, left, right);
  const direct = left * right;
  console.log(`${left} ${right} ${lookup} ${direct}`);
}
