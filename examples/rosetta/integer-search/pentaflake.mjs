// An instanced drawing. Each level gives five displacements for
// copies of its child. The final row of pairs gives the leaf polygon.
const vertices = Array.from({ length: 5 }, (_, i) => [
  Math.round(10000 * Math.sin((i * 2 * Math.PI) / 5)),
  Math.round(10000 * Math.cos((i * 2 * Math.PI) / 5)),
]).flat();
let current = vertices;
const expected = [];
for (let i = 0; i < 5; i++) {
  const next = current.map((v) => Math.round(v * 0.382));
  expected.push(...current.map((x, j) => x - next[j]));
  current = next;
}
expected.push(...current);
export const pentaflake = {
  pageid: 10843,
  revision: 417623,
  expected,
  plot: { kind: 'pentaflake' },
  js: `for (let depth = 0; depth <= 5; depth++) {
 for (let point = 0; point < 5; point++) {
  let index = point;
  if (point > 2) { index = 5 - point; }
  let x = 0;
  let y = 10000;
  if (index === 1) {
   x = 9511;
   y = 3090;
  }
  if (index === 2) {
   x = 5878;
   y = 0 - 8090;
  }
  if (point > 2) { x = 0 - x; }
  for (let level = 0; level <= depth; level++) {
   let a = Math.trunc((382 * x + 10000500) / 1000) - 10000;
   let b = Math.trunc((382 * y + 10000500) / 1000) - 10000;
   if (level === 5) {
    a = 0;
    b = 0;
   }
   if (level === depth) {
    console.log(x - a);
    console.log(y - b);
   }
   x = a;
   y = b;
  }
 }
}`,
  python: `a = 10000
b = 9511
c = 3090
d = 5878
e = 8090
depth = 0
while depth <= 5:
    index = 0
    while index < 10:
        value = a
        sign = 1
        if index == 0:
            value = 0
        if index == 2:
            value = b
        if index == 3:
            value = c
        if index == 4:
            value = d
        if index == 5:
            value = e
            sign = 0 - 1
        if index == 6:
            value = d
            sign = 0 - 1
        if index == 7:
            value = e
            sign = 0 - 1
        if index == 8:
            value = b
            sign = 0 - 1
        if index == 9:
            value = c
        product = 618 * value
        shifted = product + 499
        delta = shifted // 1000
        if depth == 5:
            delta = value
        coordinate = sign * delta
        print(coordinate)
        index = index + 1
    ${['a', 'b', 'c', 'd', 'e'].map((v) => `product = 382 * ${v}\n    rounded = product + 500\n    ${v} = rounded // 1000`).join('\n    ')}
    depth = depth + 1`,
};
