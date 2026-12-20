import { sequence } from './primes.mjs';

// Each triple represents (x + iy)/√d. Orders dividing eight
// make this exact with d equal to one or two.
export const unity = {
  pageid: 788,
  revision: 420164,
  expected: [1, 2, 4, 8].flatMap((n) =>
    sequence(n, 0).flatMap((k) => {
      const angle = (2 * Math.PI * k) / n;
      const d = n === 8 && k % 2 ? 2 : 1;
      return [
        Math.round(Math.sqrt(d) * Math.cos(angle)) || 0,
        Math.round(Math.sqrt(d) * Math.sin(angle)) || 0,
        d,
      ];
    })
  ),
  // Walk the eighth roots by repeated multiplication by (1+i)/√2.
  // For each order take evenly spaced entries.
  js: `let order = 1;
while (order <= 8) {
  const stride = Math.trunc(8 / order);
  let x = 1;
  let y = 0;
  let divisor = 1;
  for (let index = 0; index < 8; index++) {
    if (index % stride === 0) {
      console.log(x);
      console.log(y);
      console.log(divisor);
    }
    const next = x - y;
    y = x + y;
    x = next;
    divisor *= 2;
    if (divisor === 4) {
      x = Math.trunc(x / 2);
      y = Math.trunc(y / 2);
      divisor = 1;
    }
  }
  order *= 2;
}`,
  // Construct each root separately from its quadrant and the
  // residual angle, which is either zero or forty-five degrees.
  python: `order = 1
while order <= 8:
    index = 0
    while index < order:
        scaled = index * 8
        octant = scaled // order
        quadrant = octant // 2
        x = 1
        y = octant % 2
        divisor = y + 1
        while quadrant > 0:
            previous = x
            x = 0 - y
            y = previous
            quadrant = quadrant - 1
        print(x)
        print(y)
        print(divisor)
        index = index + 1
    order = order * 2`,
};
