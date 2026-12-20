// Heap indices enumerate a trunk and seven generations of descendants.
function tree() {
  const squares = [];
  function grow(i, x, y, u, v) {
    const a = x - v;
    const b = y + u;
    const p = (u - v) / 2;
    const q = (u + v) / 2;
    squares[i - 1] = [x, y, x + u, y + v, a + u, b + v, a, b, x, y];
    if (i < 128) {
      grow(2 * i, a, b, p, q);
      grow(2 * i + 1, a + p, b + q, q, -p);
    }
  }
  grow(1, 0, 0, 128, 0);
  return squares.flat();
}
export const pythagorasTree = {
  pageid: 7979,
  revision: 420234,
  plot: { kind: 'squares' },
  expected: tree(),
  js: `for (let node = 1; node < 256; node++) {
  let x = 0;
  let y = 0;
  let u = 128;
  let v = 0;
  let scale = 1;
  while (scale * 2 <= node) {
    scale *= 2;
  }
  while (scale > 1) {
    scale = Math.trunc(scale / 2);
    const right = Math.trunc(node / scale) % 2;
    const a = x - v;
    const b = y + u;
    const p = Math.trunc((u - v) / 2);
    const q = Math.trunc((u + v) / 2);
    x = a + right * p;
    y = b + right * q;
    u = p;
    v = q;
    if (right === 1) {
      u = q;
      v = 0 - p;
    }
  }
  console.log(x);
  console.log(y);
  console.log(x + u);
  console.log(y + v);
  console.log(x + u - v);
  console.log(y + u + v);
  console.log(x - v);
  console.log(y + u);
  console.log(x);
  console.log(y);
}`,
  // Work with both endpoints of a base. The apex is the top
  // midpoint displaced by half the outward perpendicular.
  python: `index = 1
while index < 256:
    path = 1
    code = index
    while code > 1:
        bit = code % 2
        path = path * 2
        path = path + bit
        code = code // 2
    x = 0
    y = 0
    a = 128
    b = 0
    while path > 1:
        dx = a - x
        dy = b - y
        x = x - dy
        y = y + dx
        a = a - dy
        b = b + dx
        horizontal = x + a
        vertical = y + b
        horizontal = horizontal - dy
        vertical = vertical + dx
        p = horizontal // 2
        q = vertical // 2
        turn = path % 2
        if turn == 0:
            a = p
            b = q
        if turn == 1:
            x = p
            y = q
        path = path // 2
    print(x)
    print(y)
    print(a)
    print(b)
    dx = a - x
    dy = b - y
    u = a - dy
    v = b + dx
    print(u)
    print(v)
    u = x - dy
    v = y + dx
    print(u)
    print(v)
    print(x)
    print(y)
    index = index + 1`,
};
