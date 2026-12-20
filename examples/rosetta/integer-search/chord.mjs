// The exact centers share a square root and use input units of 1/10000.
export const chord = {
  pageid: 9455,
  revision: 419303,
  expected: [
    2, 9999, 12221, 7531, 7531, 1486568078, 113431922, 1, 0, 20000, -1, 0, -2,
    2468, 19752,
  ],
  js: `function circles(x, y, u, v, radius) {
  const horizontal = u - x;
  const vertical = v - y;
  const square = horizontal * horizontal + vertical * vertical;
  const diameter = 2 * radius;
  let count = 0;
  if (square < diameter * diameter) {
    count = 2;
  }
  if (square === diameter * diameter) {
    count = 1;
  }
  if (square === 0) {
    count = 0 - 1;
    if (radius === 0) {
      count = 0 - 2;
    }
  }
  return count;
}
for (let sample = 0; sample < 5; sample++) {
  let a = 1234;
  let b = 9876;
  let c = 8765;
  let d = 2345;
  let r = 20000;
  if (sample === 1) {
    a = 0;
    b = 20000;
    c = 0;
    d = 0;
    r = 10000;
  }
  if (sample === 2 || sample === 4) {
    c = a;
    d = b;
  }
  if (sample === 3) {
    r = 5000;
  }
  if (sample === 4) {
    r = 0;
  }
  const kind = circles(a, b, c, d, r);
  console.log(kind);
  if (kind > 0 || kind === 0 - 2) {
    console.log(a + c);
    console.log(b + d);
  }
  if (kind === 2) {
    const dx = c - a;
    const dy = b - d;
    const length = dx * dx + dy * dy;
    console.log(dy);
    console.log(dx);
    console.log(4 * r * r - length);
    console.log(length);
  }
}`,
  python: `index = 0
while index < 5:
    x = 1234
    y = 9876
    u = 8765
    v = 2345
    radius = 20000
    if index == 1:
        x = 0
        y = 20000
        u = 0
        v = 0
        radius = 10000
    if index == 2:
        u = x
        v = y
    if index == 3:
        radius = 5000
    if index == 4:
        u = x
        v = y
        radius = 0
    normalx = y - v
    normaly = u - x
    first = normalx * normalx
    second = normaly * normaly
    norm = first + second
    size = radius * radius
    size = size * 4
    residual = size - norm
    kind = 0
    if residual == 0:
        kind = 1
    if residual > 0:
        kind = 2
    if norm == 0:
        kind = 0 - 1
        if radius == 0:
            kind = kind - 1
    print(kind)
    infinite = 0 - 1
    if kind != 0:
        if kind != infinite:
            midx = x + u
            midy = y + v
            print(midx)
            print(midy)
    if kind == 2:
        print(normalx)
        print(normaly)
        print(residual)
        print(norm)
    index = index + 1`,
};
