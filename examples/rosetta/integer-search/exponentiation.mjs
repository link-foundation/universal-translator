// Page 959. For a nonintegral base, keep the exact ratio 1.5 = 3/2
// throughout. The Python example also tests the overloaded ** operator.
export const exponentiation = {
  pageid: 959,
  revision: 419875,
  expected: [1, 125, 243, 32],
  js: `function raised(base, exponent) {
  let product = 1;
  while (exponent > 0) {
    if (exponent % 2 === 1) {
      product *= base;
    }
    exponent = Math.trunc(exponent / 2);
    base *= base;
  }
  return product;
}
console.log(raised(7, 0));
console.log(raised(5, 3));
console.log(raised(3, 5));
console.log(raised(2, 5));`,
  python: `trial = 0
while trial < 4:
    factor = 7
    count = 0
    if trial == 1:
        factor = 5
        count = 3
    if trial > 1:
        factor = 5 - trial
        count = 5
    product = 1
    while count > 0:
        product = factor * product
        count = count - 1
    print(product)
    trial = trial + 1`,
};

// Page 10021. Compare the language's own grouping with both explicit
// groupings. The independent inputs evaluate each stage as a product.
export const powerOrder = {
  pageid: 10021,
  revision: 419780,
  expected: [1953125, 15625, 1953125],
  stdoutFormat: 'decimal-lines',
  js: `console.log(5 ** 3 ** 2);
console.log((5 ** 3) ** 2);
console.log(5 ** (3 ** 2));`,
  python: `grouping = 0
while grouping < 3:
    factor = 3
    degree = 2
    if grouping == 1:
        factor = 5
        degree = 3
    inner = 1
    while degree > 0:
        inner = inner * factor
        degree = degree - 1
    factor = 5
    degree = inner
    if grouping == 1:
        factor = inner
        degree = 2
    outer = 1
    while degree > 0:
        outer = outer * factor
        degree = degree - 1
    print(outer)
    grouping = grouping + 1`,
};
