// For the line y = x - 1/2 the integer grid labels are exactly y >= x.
// The boundary pixel on the left keeps all eight rows the same width.
const rows = Array.from({ length: 8 }, (_, row) =>
  Number('1'.repeat(9 - row) + '0'.repeat(row))
);

export const perceptron = {
  pageid: 11219,
  revision: 417759,
  expected: [-9, 9, 3, ...rows],
  js: `let state = 14;
state = (25173 * state + 13849) % 65536;
let a = Math.trunc(state / 8192) - 4;
state = (25173 * state + 13849) % 65536;
let b = Math.trunc(state / 8192) - 4;
state = (25173 * state + 13849) % 65536;
let bias = Math.trunc(state / 8192) - 4;
for (let round = 0; round < 256; round++) {
  state = (25173 * state + 13849) % 65536;
  const x = Math.trunc(state / 8192) - 4;
  state = (25173 * state + 13849) % 65536;
  const y = Math.trunc(state / 8192) - 4;
  let label = 0;
  if (y >= x) { label = 1; }
  let prediction = 0;
  if (a * x + b * y + bias >= 0) { prediction = 1; }
  const error = label - prediction;
  a += x * error;
  b += y * error;
  bias += error;
}
console.log(a);
console.log(b);
console.log(bias);
for (let y = 3; y >= 0 - 4; y--) {
  let row = 1;
  for (let x = 0 - 4; x < 4; x++) {
    row *= 10;
    if (a * x + b * y + bias >= 0) { row++; }
  }
  console.log(row);
}`,
  // Consume a single stream of weights and coordinate pairs. Apply a
  // signed update only on examples lying on the wrong side.
  python: `seed = 14
a = 0
b = 0
bias = 0
x = 0
index = 0
while index < 515:
    seed = seed * 25173
    seed = seed + 13849
    seed = seed % 65536
    point = seed // 8192
    point = point - 4
    if index == 0:
        a = point
    if index == 1:
        b = point
    if index == 2:
        bias = point
    if index > 2:
        parity = index % 2
        if parity == 1:
            x = point
        if parity == 0:
            y = point
            score = a * x
            term = b * y
            score = score + term
            score = score + bias
            if y < x:
                if 0 <= score:
                    a = a - x
                    b = b - y
                    bias = bias - 1
            if x <= y:
                if score < 0:
                    a = a + x
                    b = b + y
                    bias = bias + 1
    index = index + 1
print(a)
print(b)
print(bias)
y = 3
lower = 0 - 4
while lower <= y:
    pixel = b * y
    pixel = pixel + bias
    offset = a * lower
    pixel = pixel + offset
    row = 1
    column = 0
    while column < 8:
        row = row * 10
        if 0 <= pixel:
            row = row + 1
        pixel = pixel + a
        column = column + 1
    print(row)
    y = y - 1`,
};
