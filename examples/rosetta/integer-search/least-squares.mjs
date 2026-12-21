import { pack } from './packed.mjs';

// Each residual is orthogonal to the intercept, x and x² columns.
const residuals = [1, -3, 3, -1, 0, 0];
const observations = residuals.map((error, index) => {
  const x = index + 1;
  return 16 + 2 + 3 * x - x * x + error;
});

export const leastSquares = {
  pageid: 2304,
  revision: 416759,
  expected: [2, 3, -1],
  js: `let samples = ${pack(observations, 32)};
let sx = 0;
let sz = 0;
let sy = 0;
let xx = 0;
let zz = 0;
let xz = 0;
let xy = 0;
let zy = 0;
for (let x = 1; x <= 6; x++) {
  const z = x * x;
  const y = samples % 32 - 16;
  samples = Math.trunc(samples / 32);
  sx += x;
  sz += z;
  sy += y;
  xx += x * x;
  zz += z * z;
  xz += x * z;
  xy += x * y;
  zy += z * y;
}
const p = 6 * xx - sx * sx;
const q = 6 * zz - sz * sz;
const r = 6 * xz - sx * sz;
const u = 6 * xy - sx * sy;
const v = 6 * zy - sz * sy;
const divisor = p * q - r * r;
const b = Math.trunc((u * q - r * v) / divisor);
const c = Math.trunc((p * v - r * u) / divisor);
console.log(Math.trunc((sy - b * sx - c * sz) / 6));
console.log(b);
console.log(c);`,
  python: `data = ${pack([...observations].reverse(), 32)}
total = 0
linear = 0
quadratic = 0
norm = 0
square = 0
u = 5
limit = 0 - 6
while u > limit:
    code = data % 32
    y = code - 16
    data = data // 32
    uu = u * u
    scaled = 3 * uu
    v = scaled - 35
    vv = v * v
    uy = u * y
    vy = v * y
    total = total + y
    norm = norm + uu
    square = square + vv
    linear = linear + uy
    quadratic = quadratic + vy
    u = u - 2
twice = linear * 2
slope = twice // norm
scaled = quadratic * 12
c = scaled // square
correction = c * 7
b = slope - correction
bx = b * 21
cz = c * 91
rest = total - bx
numerator = rest - cz
a = numerator // 6
print(a)
print(b)
print(c)`,
};
