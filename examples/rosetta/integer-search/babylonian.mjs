// Compare every lattice vector in a box large enough for the first 40
// points. At equal length the smallest positive clockwise angle wins.
function spiral() {
  let x = 0;
  let y = 1;
  let u = 0;
  let v = 1;
  const points = [0, 0, x, y];
  while (points.length < 80) {
    const candidates = [];
    for (let a = -12; a <= 12; a++) {
      for (let b = -12; b <= 12; b++) {
        const norm = a * a + b * b;
        const turn = Math.atan2(v * a - u * b, u * a + v * b);
        if (norm > u * u + v * v && turn > 0) {
          candidates.push({ a, b, norm, turn });
        }
      }
    }
    candidates.sort((s, t) => s.norm - t.norm || s.turn - t.turn);
    u = candidates[0].a;
    v = candidates[0].b;
    x += u;
    y += v;
    points.push(x, y);
  }
  return points;
}

export const babylonian = {
  pageid: 14256,
  revision: 418180,
  plot: { kind: 'path' },
  expected: spiral(),
  // Visit squared lengths in order and scan both signed coordinates.
  js: `let x = 0;
let y = 0;
console.log(x);
console.log(y);
y++;
console.log(x);
console.log(y);
let u = 0;
let v = 1;
let norm = 1;
let bound = 1;
let count = 2;
while (count < 40) {
  norm++;
  if (bound * bound < norm) {
    bound++;
  }
  let best = 0 - norm;
  let next = 0;
  let rise = 0;
  for (let a = 0 - bound; a <= bound; a++) {
    for (let b = 0 - bound; b <= bound; b++) {
      if (a * a + b * b === norm) {
        if (v * a > u * b) {
          const dot = u * a + v * b;
          if (dot > best) {
            best = dot;
            next = a;
            rise = b;
          }
        }
      }
    }
  }
  if (best > 0 - norm) {
    u = next;
    v = rise;
    x += u;
    y += v;
    console.log(x);
    console.log(y);
    count++;
  }
}`,
  // In each column of one quadrant take the first point beyond the
  // previous radius. Rotate it four ways. Nonnegative dot products
  // restrict the turn to at most 90 degrees, so minimize the cross product.
  python: `x = 0
y = 0
print(x)
print(y)
y = 1
print(x)
print(y)
u = 0
v = 1
norm = 1
dx = 0
dy = 0
count = 2
while count < 40:
    limit = norm * 4
    angle = limit
    a = 0
    b = 1
    square = 1
    while square <= norm:
        b = b + 1
        square = b * b
    while b > 0:
        horizontal = a * a
        vertical = b * b
        size = horizontal + vertical
        if size > norm:
            if size <= limit:
                p = a
                q = b
                rot = 0
                while rot < 4:
                    left = p * v
                    right = q * u
                    cross = left - right
                    left = p * u
                    right = q * v
                    dot = left + right
                    if cross > 0:
                        if 0 <= dot:
                            if size < limit:
                                angle = cross + 1
                            if cross < angle:
                                angle = cross
                                limit = size
                                dx = p
                                dy = q
                    saved = p
                    p = q
                    q = 0 - saved
                    rot = rot + 1
            b = b - 1
            if b == 0:
                if horizontal <= norm:
                    b = 1
                    a = a + 1
        if size <= norm:
            a = a + 1
            b = b + 1
    norm = limit
    u = dx
    v = dy
    x = x + u
    y = y + v
    print(x)
    print(y)
    count = count + 1`,
};
