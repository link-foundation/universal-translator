import { directions, halfTurn } from './spirals.mjs';
import { indent } from './primes.mjs';

export const riemannSurface = {
  pageid: 22126,
  revision: 416756,
  plot: { kind: 'mesh', columns: 13 },
  expected: Array.from({ length: 169 }, (_, i) => {
    const u = Math.floor(i / 13) - 6;
    const v = (i % 13) - 6;
    return [u ** 2 - v ** 2, 2 * u * v || 0, 10 * u];
  }).flat(),
  js: `for (let row = 0; row < 13; row++) {
  for (let column = 0; column < 13; column++) {
    const u = row - 6;
    const v = column - 6;
    console.log(u * u - v * v);
    console.log(0 + 2 * u * v);
    console.log(10 * u);
  }
}`,
  python: `index = 0
while index < 169:
    row = index // 13
    column = index % 13
    total = row + column
    plus = total - 12
    minus = row - column
    product = plus * minus
    real = product + 0
    a = plus * plus
    b = minus * minus
    twice = a - b
    imaginary = twice // 2
    scaled = row * 10
    height = scaled - 60
    print(real)
    print(imaginary)
    print(height)
    index = index + 1`,
};

// Rows are circles except for the stadium's two straightaways. Its
// semicircles have independent endpoints at corresponding tangent angles.
function rings({
  pageid,
  revision,
  rows,
  geometry,
  profile,
  reference,
  stadium = false,
  spin = false,
}) {
  const columns = stadium ? 14 : 12;
  const expected = [];
  for (let row = 0; row < rows; row++) {
    const [radius, z] = geometry(row);
    for (let i = 0; i < columns; i++) {
      const offset = stadium ? (i < 7 ? 50000 : -50000) : 0;
      const theta = ((stadium ? i - 3 - Number(i >= 7) : i) * Math.PI) / 6;
      expected.push(
        offset + radius * Math.round(1000 * Math.cos(theta)),
        radius * Math.round(1000 * Math.sin(theta)) || 0,
        z
      );
    }
  }
  return {
    pageid,
    revision,
    expected,
    plot: { kind: 'mesh', columns, closed: true, spin },
    js: `for (let row = 0; row < ${rows}; row++) {
${indent(profile)}
  for (let column = 0; column < ${columns}; column++) {
${
  stadium
    ? `    let offset = 50000;
    let bearing = column + 9;
    if (column > 6) {
      offset = 0 - 50000;
      bearing -= 1;
    }
    const angle = bearing % 12;`
    : '    const angle = column;'
}
${indent(indent(directions))}
    console.log(${stadium ? 'offset + ' : '0 + '}radius * dx);
    console.log(0 + radius * dy);
    console.log(z);
  }
}`,
    python: `row = 0
while row < ${rows}:
${indent(reference)}
    column = 0
    while column < ${columns}:
${
  stadium
    ? `        turn = column % 7
        phase = turn + 9
        angle = phase % 12`
    : '        angle = column'
}
${indent(indent(halfTurn))}
        x = radius * dx
        y = radius * dy
${
  stadium
    ? `        x = x + 50000
        if column > 6:
            x = 0 - x
            y = 0 - y
`
    : ''
}        x = x + 0
        y = y + 0
        print(x)
        print(y)
        print(z)
        column = column + 1
    row = row + 1`,
  };
}

export const catenoid = rings({
  pageid: 22136,
  revision: 418488,
  rows: 7,
  geometry(row) {
    const t = (row - 3) * Math.LN2;
    return [Math.round(32 * Math.cosh(t)), 22181 * (row - 3)];
  },
  profile: `let k = row - 3;
if (k < 0) {
  k = 0 - k;
}
let power = 1;
for (let index = 0; index < k; index++) {
  power *= 2;
}
const radius = 16 * power + Math.trunc(16 / power);
const z = (row - 3) * 22181;`,
  reference: `previous = 257
radius = 130
step = 0
while step < row:
    multiple = 5 * radius
    half = multiple // 2
    following = half - previous
    previous = radius
    radius = following
    step = step + 1
distance = row * 22181
z = distance - 66543`,
});

export const sphere = rings({
  pageid: 22230,
  revision: 420817,
  rows: 7,
  spin: true,
  geometry(row) {
    const t = ((row - 3) * Math.PI) / 6;
    return [
      Math.round(1000 * Math.cos(t)),
      1000 * Math.round(1000 * Math.sin(t)),
    ];
  },
  profile: `let radius = 0;
let z = 1000000;
if (row === 1 || row === 5) {
  radius = 500;
  z = 866000;
}
if (row === 2 || row === 4) {
  radius = 866;
  z = 500000;
}
if (row === 3) {
  radius = 1000;
  z = 0;
}
if (row < 3) {
  z = 0 - z;
}`,
  reference: `latitude = row + 9
angle = latitude % 12
${halfTurn}
radius = dx
z = 1000 * dy`,
});

export const stadium = rings({
  pageid: 22266,
  revision: 420819,
  rows: 6,
  stadium: true,
  spin: true,
  geometry(row) {
    return [32 + 4 * row, 800 * row ** 2];
  },
  profile: `const radius = 32 + 4 * row;
const z = 800 * row * row;`,
  reference: `radius = 32
z = 0
step = 0
rise = 800
while step < row:
    radius = radius + 4
    z = z + rise
    rise = rise + 1600
    step = step + 1`,
});
