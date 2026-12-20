// Golden-section split, rounded in the fixed-point wedge coordinate system.
function divide(a, b) {
  return a.map((v, i) => Math.round((382 * v + 618 * b[i]) / 1000));
}
function wedge() {
  let triangles = [[0, [0, 309], [951, 0], [951, 618]]];
  for (let level = 0; level < 4; level++) {
    triangles = triangles.flatMap(([kind, a, b, c]) => {
      if (kind === 0) {
        const p = divide(a, b);
        return [
          [0, c, p, b],
          [1, p, c, a],
        ];
      }
      const q = divide(b, a),
        r = divide(b, c);
      return [
        [1, r, c, a],
        [1, q, r, b],
        [0, r, q, a],
      ];
    });
  }
  return triangles.flatMap(([kind, a, b, c]) => [
    a[0],
    b[0],
    c[0],
    a[1],
    b[1],
    c[1],
    kind,
  ]);
}

export const penrose = {
  pageid: 11199,
  revision: 417530,
  plot: { kind: 'penrose' },
  expected: wedge(),
  js: `for (let index = 0; index < 81; index++) {
  for (let axis = 0; axis < 2; axis++) {
    let a = 0;
    let b = 951;
    let c = 951;
    if (axis === 1) {
      a = 309;
      b = 0;
      c = 618;
    }
    let kind = 0;
    let valid = 1;
    let power = 27;
    while (power > 0) {
      let branch = Math.floor(index / power) % 3;
      let old = kind;
      let saved = a;
      if (old === 0) {
        let p = Math.floor((382 * a + 618 * b + 500) / 1000);
        if (branch === 0) {
          a = c;
          c = b;
          b = p;
        }
        if (branch === 1) {
          a = p;
          b = c;
          c = saved;
          kind = 1;
        }
        if (branch === 2) {
          valid = 0;
        }
      }
      if (old === 1) {
        let q = Math.floor((382 * b + 618 * a + 500) / 1000);
        let r = Math.floor((382 * b + 618 * c + 500) / 1000);
        if (branch === 0) {
          a = r;
          b = c;
          c = saved;
        }
        if (branch === 1) {
          a = q;
          c = b;
          b = r;
        }
        if (branch === 2) {
          a = r;
          b = q;
          c = saved;
          kind = 0;
        }
      }
      power = Math.floor(power / 3);
    }
    if (valid === 1) {
      console.log(a);
      console.log(b);
      console.log(c);
      if (axis === 1) {
        console.log(kind);
      }
    }
  }
}`,
  python: `index = 0
while index < 162:
    path = index // 2
    axis = index % 2
    a = 0
    b = 951
    c = 951
    if axis == 1:
        a = 309
        b = 0
        c = 618
    kind = 0
    valid = 1
    level = 0
    while level < 4:
        child = path // 27
        rest = path % 27
        path = rest * 3
        base = kind * 3
        rule = base + child
        x = a
        y = b
        if kind == 1:
            x = b
            y = a
        diff = y - x
        scaled = diff * 618
        biased = scaled + 1000500
        step = biased // 1000
        sum = x + step
        p = sum - 1000
        gap = c - b
        factor = gap * 618
        offset = factor + 1000500
        move = offset // 1000
        total = b + move
        r = total - 1000
        if rule == 0:
            a = c
            c = b
            b = p
        if rule == 1:
            a = p
            b = c
            c = x
            kind = 1
        if rule == 2:
            valid = 0
        if rule == 3:
            a = r
            b = c
            c = y
        if rule == 4:
            a = p
            b = r
            c = x
        if rule == 5:
            a = r
            b = p
            c = y
            kind = 0
        level = level + 1
    if valid == 1:
        print(a)
        print(b)
        print(c)
        if axis == 1:
            print(kind)
    index = index + 1`,
};

export function penroseSvg(values) {
  const triangles = [];
  for (let i = 0; i < values.length; i += 7) {
    const [x, y, z, u, v, w, kind] = values.slice(i, i + 7);
    const outline = `M${y} ${v - 309} L${x} ${u - 309} L${z} ${w - 309}`;
    const fill = kind ? '#58babc' : '#ffd072';
    triangles.push(
      `<path d="${outline}Z" fill="${fill}" stroke="${fill}" stroke-width="2"/><path d="${outline}" fill="none" stroke="#132f49" stroke-width="6" stroke-linejoin="round"/>`
    );
  }
  const copies = Array.from(
    { length: 10 },
    (_, i) =>
      `<use href="#sector" transform="rotate(${i * 36}) scale(1 ${i % 2 ? -1 : 1})"/>`
  );
  return {
    box: '-640 -480 1280 960',
    body: `<defs><g id="sector">${triangles.join('\n')}</g></defs><svg x="-640" y="-480" width="1280" height="960" viewBox="-640 -480 1280 960" overflow="hidden">${copies.join('\n')}</svg>`,
  };
}
