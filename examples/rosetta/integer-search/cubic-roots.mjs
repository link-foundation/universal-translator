// The page's triangular matrix and a matrix whose leading block
// interchanges x and y. Both have integer eigenvalues in [-3,3].
export const cubicEigenvalues = {
  pageid: 20222,
  revision: 420886,
  expected: [1, -3, 3, -1, 1, 0, 1, 0, 1, 0, 1, -2, -1, 2, -1, 0, 1, 0, 2, 0],
  js: `for (let row = 0; row < 2; row++) {
  const a = 1 - row;
  const b = 2 * row - 1;
  const c = row;
  const d = 1 - row;
  const f = 1 + row;
  const linear = 0 - a - d;
  const coupling = row - 1;
  const constant = a * d - b * c;
  const lower = 0;
  const second = linear - f;
  const third = constant - f * linear - coupling * lower;
  const last = 0 - f * constant;
  console.log(1);
  console.log(second);
  console.log(third);
  console.log(last);
  for (let i = 0; i < 7; i++) {
    const x = i - 3;
    const value = ((x + second) * x + third) * x + last;
    if (value === 0) {
      console.log(x);
      console.log(value);
      if (3 * x * x + 2 * second * x + third === 0) {
        console.log(x);
        console.log(value);
        if (3 * x + second === 0) {
          console.log(x);
          console.log(value);
        }
      }
    }
  }
}`,
  python: `example = 0
while example < 2:
    one = 1
    diag = 1 - example
    tail = example + 1
    upper = 2 * example
    upper = upper - 1
    lower = example
    minor = diag * diag
    product = upper * lower
    leading = minor - product
    other = diag * tail
    pair = 2 * diag
    trace = pair + tail
    quadratic = 0 - trace
    sum = other + other
    linear = leading + sum
    determinant = leading * tail
    constant = 0 - determinant
    print(one)
    print(quadratic)
    print(linear)
    print(constant)
    x = 0 - 3
    degree = 3
    a = quadratic
    b = linear
    c = constant
    while degree > 0:
        u = a + x
        term = x * u
        v = term + b
        term = x * v
        residue = term + c
        if degree == 2:
            residue = v
        if degree == 1:
            residue = u
        if residue == 0:
            print(x)
            print(residue)
            a = u
            b = v
            degree = degree - 1
        if residue != 0:
            x = x + 1
    example = example + 1`,
};
