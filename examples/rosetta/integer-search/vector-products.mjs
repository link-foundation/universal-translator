// Component zero selects the scalar dot product. Components 1 through
// 3 select x, y and z of the cross product.
export const vectorProducts = {
  pageid: 6845,
  revision: 419219,
  expected: [49, 5, 5, -7, 6, -267, 204, -3],
  js: `function dotAndCross(component, vector, u, v, w) {
  const x = Math.trunc(vector / 100);
  const y = Math.trunc(vector / 10) % 10;
  const z = vector % 10;
  let answer = x * u + y * v + z * w;
  if (component === 1) {
    answer = y * w - z * v;
  }
  if (component === 2) {
    answer = z * u - x * w;
  }
  if (component === 3) {
    answer = x * v - y * u;
  }
  return answer;
}
let first = 0;
let second = 0;
let third = 0;
for (let phase = 0; phase < 3; phase++) {
  let a = 3;
  let b = 4;
  let c = 5;
  let d = 4;
  let e = 3;
  let f = 5;
  if (phase === 0) {
    a = d;
    b = e;
    c = f;
    d = 0 - 5;
    e = 0 - 12;
    f = 0 - 13;
  }
  if (phase === 2) {
    d = first;
    e = second;
    f = third;
  }
  for (let index = 0; index < 4; index++) {
    const value = dotAndCross(index, 100 * a + 10 * b + c, d, e, f);
    if (phase > 0) {
      console.log(value);
    }
    if (phase === 0) {
      if (index === 1) {
        first = value;
      }
      if (index === 2) {
        second = value;
      }
      if (index === 3) {
        third = value;
      }
    }
  }
}`,
  // Use the cyclic invariance of the scalar triple product and the
  // vector identity a × (b × c) = (a · c)b − (a · b)c.
  python: `x = 3
y = 4
z = 5
u = 4
v = 3
w = 5
p = 0 - 5
q = 0 - 12
r = 0 - 13
first = x * u
second = y * v
third = z * w
dot = first + second
dot = dot + third
print(dot)
left = y * w
right = z * v
a = left - right
left = z * u
right = x * w
b = left - right
left = x * v
right = y * u
c = left - right
print(a)
print(b)
print(c)
first = a * p
second = b * q
third = c * r
scalar = first + second
scalar = scalar + third
print(scalar)
first = x * p
second = y * q
third = z * r
other = first + second
other = other + third
left = other * u
right = dot * p
value = left - right
print(value)
left = other * v
right = dot * q
value = left - right
print(value)
left = other * w
right = dot * r
value = left - right
print(value)`,
};
