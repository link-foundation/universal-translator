import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// Each convex polygon is a cyclic vector of vertex pairs. Normalize
// winding for inward edge normals. Translation and uniform scaling
// preserve overlap, including the half units on page 11519.
function encode(points, base, clockwise) {
  const area = points.reduce((sum, [x, y], i) => {
    const [u, v] = points[(i + 1) % points.length];
    return sum + x * v - y * u;
  }, 0);
  const oriented = area < 0 === clockwise ? points : [...points].reverse();
  if (
    points.flat().some((v) => !Number.isInteger(v) || v < 0 || v >= base) ||
    points.some(([x, y]) => x === 0 && y === 0)
  ) {
    throw new RangeError('Coordinates must fit nonzero vertex pairs');
  }
  return pack(oriented.flat(), base);
}

// The rectangle input is [x,y,width,height]. Build its packed corners
// at runtime, using opposite traversal directions.
const jsRectangle = `packed = (packed % 100) * 1010101 + (Math.trunc(packed / 100) % 10) * 10100 + Math.trunc(packed / 1000) * 10100000;`;
const pyRectangle = `x = packed % 10
y = packed // 10
y = y % 10
dx = packed // 100
dx = dx % 10
dy = packed // 1000
u = x + dx
v = y + dy
packed = y * 10
packed = packed + u
packed = packed * 10
packed = packed + v
packed = packed * 10
packed = packed + u
packed = packed * 10
packed = packed + v
packed = packed * 10
packed = packed + x
packed = packed * 10
packed = packed + y
packed = packed * 10
packed = packed + x`;

function overlap(inputs, rectangle = false) {
  const count = inputs[0][0].length;
  const base = count === 3 ? 32 : 10;
  const pair = base * base;
  const stride = pair ** (count - 1);
  function codes(index, clockwise) {
    return inputs.map((shapes) => {
      const points = shapes[index];
      if (rectangle && index === 1) {
        return pack(points, base);
      }
      const coordinates =
        count === 3 ? points.map(([x, y]) => [2 * x + 20, 2 * y + 5]) : points;
      return encode(coordinates, base, clockwise);
    });
  }
  const first = select('sample', codes(0, false));
  const second = select('sample', codes(1, false));
  const jsInputs = [first, 'let a = packed;', second];
  const pyInputs = [
    lookup('sample', codes(0, true)),
    'a = packed',
    lookup('sample', codes(1, true)),
  ];
  if (rectangle) {
    jsInputs.push(jsRectangle);
    pyInputs.push(pyRectangle);
  }
  return {
    // For each counterclockwise edge find the largest inward
    // projection of the opposite polygon, including contacts.
    js: `for (let sample = 0; sample < ${inputs.length}; sample++) {
  let packed = 0;
${indent(jsInputs.join('\n'))}
  let b = packed;
  let hit = 1;
  for (let side = 0; side < 2; side++) {
    for (let edge = 0; edge < ${count}; edge++) {
      const first = a % ${pair};
      const x = first % ${base};
      const y = Math.trunc(first / ${base});
      a = Math.trunc(a / ${pair}) + first * ${stride};
      const dx = a % ${base} - x;
      const dy = Math.trunc(a / ${base}) % ${base} - y;
      let rest = b;
      let maximum = 0 - ${2 * pair};
      while (rest > 0) {
        const projection = dx * (Math.trunc(rest / ${base}) % ${base}) - dy * (rest % ${base});
        if (projection > maximum) {
          maximum = projection;
        }
        rest = Math.trunc(rest / ${pair});
      }
      if (maximum < dx * y - dy * x) {
        hit = 0;
      }
    }
    packed = a;
    a = b;
    b = packed;
  }
  console.log(hit);
}`,
    // With clockwise edges seek any vertex on the right, stopping
    // at the first witness. An empty half-plane separates the pair.
    python: `sample = 0
while sample < ${inputs.length}:
${indent(pyInputs.join('\n'))}
    b = packed
    hit = 1
    side = 0
    while side < 2:
        edge = ${count}
        while edge > 0:
            x = a % ${base}
            y = a // ${base}
            y = y % ${base}
            packed = a % ${pair}
            packed = packed * ${stride}
            a = a // ${pair}
            a = a + packed
            dx = a % ${base}
            dx = dx - x
            dy = a // ${base}
            dy = dy % ${base}
            dy = dy - y
            rest = b
            inside = 0
            while rest > 0:
                u = rest % ${base}
                u = u - x
                u = u * dy
                v = rest // ${base}
                v = v % ${base}
                v = v - y
                v = v * dx
                rest = rest // ${pair}
                if v <= u:
                    inside = 1
                    rest = 0
            if inside == 0:
                hit = 0
            edge = edge - 1
        packed = b
        b = a
        a = packed
        side = side + 1
    print(hit)
    sample = sample + 1`,
  };
}

const first = [
  [0, 0],
  [5, 0],
  [0, 5],
];
const reversed = [
  [0, 0],
  [0, 5],
  [5, 0],
];
const wedge = [
  [0, 0],
  [1, 1],
  [0, 2],
];
const diamond = [
  [1, 4],
  [4, 1],
  [7, 4],
  [4, 7],
];
const box = [
  [3, 3],
  [5, 3],
  [5, 5],
  [3, 5],
];
export const overlaps = [
  {
    pageid: 11519,
    revision: 419313,
    expected: [1, 1, 0, 1, 0, 0, 1],
    ...overlap([
      [
        first,
        [
          [0, 0],
          [5, 0],
          [0, 6],
        ],
      ],
      [reversed, reversed],
      [
        first,
        [
          [-10, 0],
          [-5, 0],
          [-1, 6],
        ],
      ],
      [
        [
          [0, 0],
          [5, 0],
          [2.5, 5],
        ],
        [
          [0, 4],
          [2.5, -1],
          [5, 4],
        ],
      ],
      [
        wedge,
        [
          [2, 1],
          [3, 0],
          [3, 2],
        ],
      ],
      [
        wedge,
        [
          [2, 1],
          [3, -2],
          [3, 4],
        ],
      ],
      [
        [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
        [
          [1, 0],
          [2, 0],
          [1, 1],
        ],
      ],
    ]),
  },
  {
    pageid: 18996,
    revision: 417182,
    expected: [1, 0, 1, 1],
    ...overlap([
      [diamond, box],
      [
        diamond,
        [
          [6, 6],
          [9, 6],
          [9, 8],
          [6, 9],
        ],
      ],
      [
        box,
        [
          [4, 1],
          [6, 3],
          [4, 6],
          [2, 4],
        ],
      ],
      [
        diamond,
        [
          [7, 4],
          [8, 3],
          [9, 4],
          [8, 5],
        ],
      ],
    ]),
  },
  {
    pageid: 18997,
    revision: 417181,
    expected: [1, 0, 1, 1],
    ...overlap(
      [
        [diamond, [3, 3, 2, 2]],
        [diamond, [6, 6, 3, 2]],
        [box, [4, 1, 1, 7]],
        [diamond, [7, 4, 2, 2]],
      ],
      true
    ),
  },
];
