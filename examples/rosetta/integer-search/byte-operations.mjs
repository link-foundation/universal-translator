// Unsigned octet representations, including for arithmetic right shift.
// The test cases exercise every legal shift and both signs.
const inputs = [0, 1, 42, 85, 128, 172, 221, 255];
function operations(a, b) {
  const signed = a >= 128 ? a - 256 : a;
  return [
    a & b,
    a | b,
    a ^ b,
    ~a & 255,
    (a << b) & 255,
    a >>> b,
    (signed >> b) & 255,
    ((a << b) | (a >>> (8 - b))) & 255,
    ((a >>> b) | (a << (8 - b))) & 255,
  ];
}
export const byteOperations = {
  pageid: 654,
  revision: 419985,
  expected: inputs.flatMap(operations),
  js: `for (let b = 0; b < 8; b++) {
  let a = 0;
${inputs
  .map(
    (value, i) => `  if (b === ${i}) {
    a = ${value};
  }`
  )
  .join('\n')}
  let both = 0;
  let unit = 1;
  for (let i = 0; i < b; i++) {
    unit *= 2;
  }
  for (let place = 1; place < 256; place *= 2) {
    both += place * (Math.trunc(a / place) % 2) * (Math.trunc(b / place) % 2);
  }
  const left = a * unit % 256;
  const right = Math.trunc(a / unit);
  const complement = Math.trunc(256 / unit);
  let fill = 0;
  if (a >= 128) {
    fill = 256 - complement;
  }
  console.log(both);
  console.log(a + b - both);
  console.log(a + b - 2 * both);
  console.log(255 - a);
  console.log(left);
  console.log(right);
  console.log(right + fill);
  console.log(left + Math.trunc(a / complement));
  console.log(right + (a % unit) * complement);
}`,
  python: `index = 0
while index < 8:
${inputs
  .map(
    (value, i) => `    if index == ${i}:
        value = ${value}`
  )
  .join('\n')}
    x = value
    y = index
    both = 0
    either = 0
    different = 0
    flipped = 0
    mask = 1
    while mask < 256:
        a = x % 2
        b = y % 2
        count = a + b
        if count == 2:
            both = both + mask
        if count > 0:
            either = either + mask
        if count == 1:
            different = different + mask
        if a == 0:
            flipped = flipped + mask
        mask = mask * 2
        x = x // 2
        y = y // 2
    left = value
    right = value
    signed = value
    forward = value
    back = value
    steps = index
    while steps > 0:
        twice = left * 2
        left = twice % 256
        right = right // 2
        sign = signed // 128
        extension = sign * 128
        half = signed // 2
        signed = extension + half
        high = forward // 128
        twice = forward * 2
        bottom = twice % 256
        forward = bottom + high
        low = back % 2
        top = low * 128
        half = back // 2
        back = half + top
        steps = steps - 1
    print(both)
    print(either)
    print(different)
    print(flipped)
    print(left)
    print(right)
    print(signed)
    print(forward)
    print(back)
    index = index + 1`,
};
