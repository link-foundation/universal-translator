export const lagrange = {
  pageid: 19840,
  revision: 420843,
  // Coefficients in ascending powers of x, multiplied by 3! to
  // preserve the exact result. The four values are 1,4,1,5.
  expected: [-126, 215, -96, 13],
  // Build each basis numerator by multiplication by x - j.
  js: `let constant = 0;
let linear = 0;
let quadratic = 0;
let cubic = 0;
let values = 5141;
for (let i = 1; i <= 4; i++) {
  let a = 1;
  let b = 0;
  let c = 0;
  let d = 0;
  let denominator = 1;
  for (let j = 1; j <= 4; j++) {
    if (i !== j) {
      d = c - d * j;
      c = b - c * j;
      b = a - b * j;
      a = 0 - a * j;
      denominator *= i - j;
    }
  }
  const factor = Math.trunc(6 * (values % 10) / denominator);
  constant += a * factor;
  linear += b * factor;
  quadratic += c * factor;
  cubic += d * factor;
  values = Math.trunc(values / 10);
}
console.log(constant);
console.log(linear);
console.log(quadratic);
console.log(cubic);`,
  // Expand each basis via elementary symmetric sums. Separate the sign
  // of the denominator so all divisions are of positive integers.
  python: `i = 4
values = 1415
constant = 0
linear = 0
quadratic = 0
cubic = 0
while i > 0:
    j = 1
    total = 0
    pairs = 0
    product = 1
    divisor = 1
    sign = 1
    while j <= 4:
        if j != i:
            total = total + j
            product = product * j
            k = j + 1
            while k <= 4:
                if k != i:
                    pair = k * j
                    pairs = pairs + pair
                k = k + 1
            difference = i - j
            if difference < 0:
                sign = 0 - sign
                difference = j - i
            divisor = divisor * difference
        j = j + 1
    height = values % 10
    scale = 6 // divisor
    weight = scale * sign
    weight = weight * height
    term = weight * product
    constant = constant - term
    term = weight * pairs
    linear = linear + term
    term = weight * total
    quadratic = quadratic - term
    cubic = cubic + weight
    values = values // 10
    i = i - 1
print(constant)
print(linear)
print(quadratic)
print(cubic)`,
};
