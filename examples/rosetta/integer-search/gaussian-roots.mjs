import { lookup, select, pack } from './packed.mjs';

// Each polynomial is split over the Gaussian integers. Horner evaluates
// successive derivatives. The second program instead expands P(z+h)
// in ascending powers and looks for the first nonzero coefficient of h.
function roots(pageid, revision, cases) {
  const descending = cases.map(([coefficients]) =>
    pack(
      coefficients.map((x) => x + 9),
      19
    )
  );
  const ascending = cases.map(([coefficients]) =>
    pack(
      coefficients
        .slice()
        .reverse()
        .map((x) => x + 9),
      19
    )
  );
  const degrees = cases.map(([coefficients]) => coefficients.length - 1);
  return {
    pageid,
    narrowRocqState: true,
    revision,
    expected: cases.flatMap(([, factors]) =>
      factors.flatMap(([x, y]) => [x, y, 0, 0])
    ),
    js: `for (let sample = 0; sample < ${cases.length}; sample++) {
 let packed = 0;
 ${select('sample', degrees)}
 const degree = packed;
 ${select('sample', descending)}
 for (let x = 0 - 3; x <= 3; x++) {
  for (let y = 0 - 3; y <= 3; y++) {
   let order = 0;
   let real = 0;
   let imag = 0;
   while (order < degree) {
    let code = packed;
    let a = 0;
    let b = 0;
    let power = degree;
    while (power > order - 1) {
     let coefficient = code % 19 - 9;
     code = Math.trunc(code / 19);
     for (let k = 0; k < order; k++) {
      coefficient *= power - k;
     }
     const next = a * x - b * y + coefficient;
     b = a * y + b * x;
     a = next;
     power = power - 1;
    }
    if (order === 0) {
     real = a;
     imag = b + 0;
    }
    order++;
    if (a !== 0) { order = degree + 1; }
    if (b !== 0) { order = degree + 1; }
    if (order <= degree) {
     console.log(x);
     console.log(y);
     console.log(real);
     console.log(imag);
    }
   }
  }
 }
}`,
    python: `sample = 0
while sample < ${cases.length}:
    packed = 0
    ${lookup('sample', degrees).replaceAll('\n', '\n    ')}
    degree = packed
    ${lookup('sample', ascending).replaceAll('\n', '\n    ')}
    x = 0 - 3
    while x <= 3:
        y = 0 - 3
        while y <= 3:
            order = 0
            real = 0
            imag = 0
            while order < degree:
                divisor = 1
                power = 0
                while power < order:
                    divisor = divisor * 19
                    power = power + 1
                code = packed // divisor
                a = 0
                b = 0
                u = 1
                v = 0
                choose = 1
                while power <= degree:
                    digit = code % 19
                    code = code // 19
                    factor = digit - 9
                    term = factor * choose
                    left = term * u
                    right = term * v
                    a = a + left
                    b = b + right
                    first = u * x
                    second = v * y
                    third = u * y
                    fourth = v * x
                    u = first - second
                    v = third + fourth
                    power = power + 1
                    top = choose * power
                    bottom = power - order
                    choose = top // bottom
                if order == 0:
                    real = a
                    imag = b + 0
                if a != 0:
                    order = degree
                if b != 0:
                    order = degree
                if order < degree:
                    print(x)
                    print(y)
                    print(real)
                    print(imag)
                order = order + 1
            y = y + 1
        x = x + 1
    sample = sample + 1`,
  };
}

export const quartics = roots(22232, 420887, [
  [
    [1, -2, 2, -2, 1],
    [
      [0, -1],
      [0, 1],
      [1, 0],
      [1, 0],
    ],
  ],
  [
    [1, -1, -7, 1, 6],
    [
      [-2, 0],
      [-1, 0],
      [1, 0],
      [3, 0],
    ],
  ],
  [
    [1, -4, 8, -8, 4],
    [
      [1, -1],
      [1, -1],
      [1, 1],
      [1, 1],
    ],
  ],
]);
export const polynomials = roots(22248, 420888, [
  [[2, 6], [[-3, 0]]],
  [
    [1, 0, 4, 0],
    [
      [0, -2],
      [0, 0],
      [0, 2],
    ],
  ],
  [
    [1, -2, 2, -2, 1, 0, 0],
    [
      [0, -1],
      [0, 0],
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 0],
    ],
  ],
]);
