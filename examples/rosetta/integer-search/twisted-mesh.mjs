import assert from 'node:assert/strict';

// Rotate the cross section by half the azimuth. Check the resulting wire
// mesh against the unquantized parameterization at every vertex.
function surface(bottle) {
  const rows = [];
  let c = 1000;
  let s = 0;
  for (let i = 0; i <= 16; i++) {
    const u = (i * Math.PI) / 8;
    const cos = Math.round((c ** 2 - s ** 2) / 1000);
    const sin = Math.round((2 * s * c) / 1000);
    for (let j = 0; j <= (bottle ? 8 : 4); j++) {
      const v = (j * Math.PI) / 4;
      const a = bottle ? Math.sin(v) : j / 2 - 1;
      const b = bottle ? Math.sin(2 * v) : 0;
      const p = Math.round(1000 * a);
      const q = Math.round(1000 * b);
      const radius = 3000 + Math.round((p * c - q * s) / 1000);
      const point = [
        Math.round((radius * cos) / 1000),
        Math.round((radius * sin) / 1000),
        Math.round((p * s + q * c) / 1000),
      ];
      const r = 3 + a * Math.cos(u / 2) - b * Math.sin(u / 2);
      const exact = [
        r * Math.cos(u),
        r * Math.sin(u),
        a * Math.sin(u / 2) + b * Math.cos(u / 2),
      ];
      point.forEach((value, k) =>
        assert.ok(Math.abs(value - 1000 * exact[k]) < 50)
      );
      rows.push(...point);
    }
    [c, s] =
      i === 15
        ? [-1000, 0]
        : [
            Math.round((981 * c - 195 * s) / 1000),
            Math.round((195 * c + 981 * s) / 1000),
          ];
  }
  return rows;
}

function mesh(bottle) {
  return {
    expected: surface(bottle),
    js: `let c = 1000;
let s = 0;
for (let i = 0; i <= 16; i++) {
  if (i === 16) {
    c = 0 - 1000;
    s = 0;
  }
  const cosine = Math.trunc((2000500 + c * c - s * s) / 1000) - 2000;
  const sine = Math.trunc((2000500 + 2 * c * s) / 1000) - 2000;
  for (let j = 0; j <= ${bottle ? 8 : 4}; j++) {
    ${
      bottle
        ? `let p = 0;
    let q = 0;
    if (j % 2 === 1) {
      p = 707;
      q = 1000;
      if (j % 4 === 3) { q = 0 - q; }
    }
    if (j % 4 === 2) { p = 1000; }
    if (j > 4) { p = 0 - p; }`
        : 'const p = j * 500 - 1000;'
    }
    const r = Math.trunc((3000500 + p * c${bottle ? ' - q * s' : ''}) / 1000);
    const x = Math.trunc((5000500 + r * cosine) / 1000) - 5000;
    const y = Math.trunc((5000500 + r * sine) / 1000) - 5000;
    const z = Math.trunc((2000500 + p * s${bottle ? ' + q * c' : ''}) / 1000) - 2000;
    console.log(x);
    console.log(y);
    console.log(z);
  }
  const next = Math.trunc((2000500 + c * 981 - s * 195) / 1000) - 2000;
  s = Math.trunc((2000500 + s * 981 + c * 195) / 1000) - 2000;
  c = next;
}`,
    // Form the second column of the rotation matrix from its first and
    // iterate through the cross section starting at the outer seam.
    python: `turns = 17
real = 1000
imag = 0
while turns > 0:
    if turns == 1:
        real = 0 - 1000
        imag = 0
    total = real + imag
    diff = real - imag
    along = total * diff
    along = along + 2000500
    along = along // 1000
    along = along - 2000
    across = real * imag
    across = across + 1000250
    across = across // 500
    across = across - 2000
    ${
      bottle
        ? `index = 0
    while index <= 8:
        width = 0
        height = 0
        if index == 1:
            width = 707
            height = 1000
        if index == 2:
            width = 1000
        if index == 3:
            width = 707
            height = 0 - 1000
        if index == 5:
            width = 0 - 707
            height = 1000
        if index == 6:
            width = 0 - 1000
        if index == 7:
            width = 0 - 707
            height = 0 - 1000`
        : `width = 0 - 1000
    while width <= 1000:`
    }
        radius = width * real
        level = width * imag${
          bottle
            ? `
        delta = height * imag
        radius = radius - delta
        delta = height * real
        level = level + delta`
            : ''
        }
        radius = radius + 3000500
        radius = radius // 1000
        level = level + 2000500
        level = level // 1000
        level = level - 2000
        axis = 0
        while axis < 2:
            factor = along
            if axis == 1:
                factor = across
            coord = factor * radius
            coord = coord + 5000500
            coord = coord // 1000
            coord = coord - 5000
            print(coord)
            axis = axis + 1
        print(level)
        ${bottle ? 'index = index + 1' : 'width = width + 500'}
    shared = total * 195
    first = real * 1176
    first = first - shared
    first = first + 2000500
    first = first // 1000
    real = first - 2000
    second = imag * 786
    second = second + shared
    second = second + 2000500
    second = second // 1000
    imag = second - 2000
    turns = turns - 1`,
  };
}

export const mobiusStrip = { pageid: 21853, revision: 416775, ...mesh(false) };
export const kleinBottle = { pageid: 22132, revision: 419178, ...mesh(true) };
