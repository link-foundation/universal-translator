export const lines = {
  pageid: 11517,
  revision: 419320,
  expected: [5, 5],
  // Solve the implicit equations ax + by = c by determinants.
  js: `const x = 4;
const y = 0;
const u = 0;
const v = 3;
const a = 10 - y;
const b = x - 6;
const c = a * x + b * y;
const d = 7 - v;
const e = u - 10;
const f = d * u + e * v;
const det = a * e - b * d;
console.log(Math.trunc((c * e - b * f) / det));
console.log(Math.trunc((a * f - c * d) / det));`,
  // Project the displacement between origins onto the second normal
  // to find the parameter along the first line. Divide only at the end.
  python: `x = 4
y = 0
u = 0
v = 3
dx = 6 - x
dy = 10 - y
width = 10 - u
height = 7 - v
gap = v - y
top = gap * width
gap = u - x
term = gap * height
top = top - term
bottom = dy * width
term = dx * height
bottom = bottom - term
step = dx * top
step = step // bottom
x = x + step
step = dy * top
step = step // bottom
y = y + step
print(x)
print(y)`,
};

export const ray = {
  pageid: 11516,
  revision: 417313,
  expected: [0, -5, 5],
  // Normal (0,0,1) and plane point (0,0,5).
  js: `const x = 0;
const y = 0;
const z = 10;
const dx = 0;
const dy = 0 - 1;
const dz = 0 - 1;
const a = 0;
const b = 0;
const c = 1;
const distance = a * (0 - x) + b * (0 - y) + c * (5 - z);
const projection = a * dx + b * dy + c * dz;
const t = Math.trunc(distance / projection);
console.log(x + t * dx);
console.log(y + t * dy);
console.log(z + t * dz);`,
  // This ray reaches the horizontal plane in an integral number of
  // steps. Walk the ray until the z coordinate reaches the plane.
  python: `x = 0
y = 0
z = 10
height = 5
while z > height:
    y = y - 1
    z = z - 1
print(x)
print(y)
print(z)`,
};
