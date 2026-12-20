import { indent } from './primes.mjs';

const offsets = [];
for (let z = 0; z < 3; z++) {
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      if ([x, y, z].filter((digit) => digit === 1).length < 2) {
        offsets.push([x, y, z]);
      }
    }
  }
}

function subdivide(level, payload) {
  return `for (let i${level} = 0; i${level} < 27; i${level}++) {
  const x${level} = i${level} % 3;
  const y${level} = Math.trunc(i${level} / 3) % 3;
  const z${level} = Math.trunc(i${level} / 9);
  if (x${level} % 2 + y${level} % 2 + z${level} % 2 < 2) {
${indent(indent(level === 2 ? subdivide(1, payload) : payload))}
  }
}`;
}

function sponge(order) {
  const expected =
    order === 1
      ? offsets.flat()
      : offsets.flatMap((point) =>
          offsets.flatMap((delta) => point.map((n, i) => 3 * n + delta[i]))
        );
  return {
    pageid: order === 1 ? 22233 : 22237,
    revision: order === 1 ? 416773 : 420939,
    plot: { kind: 'voxels', size: 3 ** order },
    expected,
    js: subdivide(
      order,
      ['x', 'y', 'z']
        .map((axis) =>
          order === 1
            ? `console.log(${axis}1);`
            : `console.log(3 * ${axis}2 + ${axis}1);`
        )
        .join('\n')
    ),
    // Count eight, four and eight cells in the three layers. The
    // middle layer has only its four corners, the outer layers skip
    // the center of their 3 by 3 square.
    python: `index = 0
while index < ${20 ** order}:
    code = index
    scale = 1
    x = 0
    y = 0
    z = 0
    while scale < ${3 ** order}:
        slot = code % 20
        layer = 0
        pos = slot
        if slot > 7:
            layer = 1
            pos = slot - 8
        if slot > 11:
            layer = 2
            pos = slot - 12
        if layer == 1:
            pos = pos * 2
            if pos > 3:
                pos = pos + 2
        if layer == 0:
            if pos > 3:
                pos = pos + 1
        if layer == 2:
            if pos > 3:
                pos = pos + 1
        column = pos % 3
        row = pos // 3
        dx = column * scale
        dy = row * scale
        dz = layer * scale
        x = x + dx
        y = y + dy
        z = z + dz
        scale = scale * 3
        code = code // 20
    print(x)
    print(y)
    print(z)
    index = index + 1`,
  };
}

export const spongeOne = sponge(1);
export const spongeTwo = sponge(2);
