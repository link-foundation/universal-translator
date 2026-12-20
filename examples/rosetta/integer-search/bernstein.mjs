// Coefficients times three, arguments times four. A blend retains
// another factor of four, so all final values are in units of 1/192.
const quadratic = [
  [3, 3, 3],
  [3, 6, 18],
];
const cubic = [
  [3, 3, 3, 3],
  [3, 5, 10, 18],
  [3, 5, 10, 30],
];
const expected = [];
for (const rows of [quadratic, cubic]) {
  for (const [index, row] of rows.entries()) {
    expected.push(...row);
    for (const x of [0.25, 7.5]) {
      const polynomial =
        1 +
        Number(index > 0) * (2 * x + 3 * x * x) +
        Number(index > 1) * 4 * x ** 3;
      expected.push(polynomial * 192);
    }
  }
}
expected.push(...cubic[0], ...cubic[1]);

export const bernstein = {
  pageid: 18680,
  revision: 418408,
  expected,
  js: `function quadraticMiddle(a, b) {
  return 3 * a + Math.trunc(3 * b / 2);
}
function cubicInner(a, b, c) {
  return 3 * a + 2 * b + c;
}
function elevation(a, b) {
  return Math.trunc((a + 2 * b) / 3);
}
function blend(a, b, t) {
  return (4 - t) * a + t * b;
}
function endpoint(a, b, c, d) {
  return 3 * (a + b + c + d);
}
for (let degree = 2; degree <= 3; degree++) {
  for (let example = 0; example < degree; example++) {
    let b = 0;
    let c = 0;
    let d = 0;
    if (example > 0) {
      b = 2;
      c = 3;
    }
    if (example === 2) {
      d = 4;
    }
    const first = 3;
    const last = endpoint(1, b, c, d);
    let second = quadraticMiddle(1, b);
    let third = last;
    if (degree === 3) {
      second = 3 + b;
      third = cubicInner(1, b, c);
    }
    console.log(first);
    console.log(second);
    console.log(third);
    if (degree === 3) {
      console.log(last);
    }
    for (let t = 1; t <= 30; t += 29) {
      const u = blend(first, second, t);
      const v = blend(second, third, t);
      const p = blend(u, v, t);
      if (degree === 2) {
        console.log(4 * p);
      }
      if (degree === 3) {
        const w = blend(third, last, t);
        const q = blend(v, w, t);
        console.log(blend(p, q, t));
      }
    }
  }
}
for (let i = 0; i < 2; i++) {
  const linear = 2 * i;
  const square = 3 * i;
  const middle = quadraticMiddle(1, linear);
  const end = endpoint(1, linear, square, 0);
  console.log(3);
  console.log(elevation(3, middle));
  console.log(elevation(end, middle));
  console.log(end);
}`,
  python: `degree = 2
while degree <= 3:
    index = 0
    while index < degree:
        leading = 3
        b = 0
        c = 0
        d = 0
        if index > 0:
            b = 6
            c = 9
        if index == 2:
            d = 12
        slope = b // degree
        second = leading + slope
        sum = leading + b
        partial = sum + c
        end = partial + d
        third = end
        if degree == 3:
            delta = c // 3
            intermediate = second + slope
            third = intermediate + delta
        print(leading)
        print(second)
        print(third)
        if degree == 3:
            print(end)
        t = 1
        while t <= 30:
            s = 4 - t
            left = leading * s
            right = second * t
            u = left + right
            left = second * s
            right = third * t
            v = left + right
            left = u * s
            right = v * t
            p = left + right
            value = 4 * p
            if degree == 3:
                left = third * s
                right = end * t
                w = left + right
                left = v * s
                right = w * t
                q = left + right
                left = p * s
                right = q * t
                value = left + right
            print(value)
            t = t + 29
        index = index + 1
    degree = degree + 1
i = 0
while i < 2:
    first = 3
    gap = i * 3
    middle = first + gap
    delta = i * 12
    last = middle + delta
    step = gap // 3
    a = middle - step
    step = delta // 3
    b = middle + step
    print(first)
    print(a)
    print(b)
    print(last)
    i = i + 1`,
};
