// Compare the historical C library sequences against arbitrary-precision
// arithmetic. Start each sequence with seed 1.
function sequence(multiplier, increment, divisor) {
  let state = 1n;
  return Array.from({ length: 10 }, () => {
    state = (multiplier * state + increment) % 2147483648n;
    return Number(state / divisor);
  });
}
export const libcRandom = {
  pageid: 7355,
  revision: 418286,
  expected: [
    ...sequence(1103515245n, 12345n, 1n),
    ...sequence(214013n, 2531011n, 65536n),
  ],
  // Two limbs of 15 and 16 bits. Reduce each cross product before
  // adding the carry, retaining only bit 30 from the high product.
  js: `for (let variant = 0; variant < 2; variant++) {
  let multiplier = 1103515245;
  let increment = 12345;
  let divisor = 1;
  if (variant === 1) {
    multiplier = 214013;
    increment = 2531011;
    divisor = 65536;
  }
  const a = multiplier % 32768;
  const b = Math.trunc(multiplier / 32768);
  let state = 1;
  for (let index = 0; index < 10; index++) {
    const low = state % 32768;
    const high = Math.trunc(state / 32768);
    const product = a * low + increment;
    let carry = Math.trunc(product / 32768);
    carry += (a * high) % 65536;
    carry += (b * low) % 65536;
    carry += (b % 2) * (high % 2) * 32768;
    state = (carry % 65536) * 32768 + product % 32768;
    console.log(Math.trunc(state / divisor));
  }
}`,
  // Convolve three base-2048 digits, reducing the last to nine bits.
  python: `variant = 0
while variant < 2:
    factor = 1103515245
    add = 12345
    output = 1
    if variant == 1:
        factor = 214013
        add = 2531011
        output = 65536
    a = factor % 2048
    rest = factor // 2048
    b = rest % 2048
    c = rest // 2048
    x = 1
    y = 0
    z = 0
    count = 0
    while count < 10:
        first = a * x
        first = first + add
        second = first // 2048
        term = a * y
        second = second + term
        term = b * x
        second = second + term
        third = second // 2048
        term = a * z
        third = third + term
        term = b * y
        third = third + term
        term = c * x
        third = third + term
        x = first % 2048
        y = second % 2048
        z = third % 512
        state = z * 2048
        state = state + y
        state = state * 2048
        state = state + x
        value = state // output
        print(value)
        count = count + 1
    variant = variant + 1`,
};
