// Walk every second vertex of a regular pentagon. Nonzero winding
// fills the central pentagon as well as the five point triangles.
const expected = Array.from({ length: 6 }, (_, i) => {
  const angle = (4 * Math.PI * i) / 5;
  return [
    Math.round(1000 * Math.sin(angle)) || 0,
    Math.round(1000 * Math.cos(angle)),
  ];
}).flat();
export const regularStar = {
  pageid: 10586,
  revision: 419353,
  plot: { kind: 'star' },
  expected,
  js: `let x = 0;
let y = 10000;
for (let point = 0; point <= 5; point++) {
 console.log(Math.trunc((x + 20005) / 10) - 2000);
 console.log(Math.trunc((y + 20005) / 10) - 2000);
 const left = 5878 * y - 8090 * x;
 const right = 0 - 5878 * x - 8090 * y;
 x = Math.trunc((left + 200005000) / 10000) - 20000;
 y = Math.trunc((right + 200005000) / 10000) - 20000;
}`,
  python: `x = 0
y = 10000
u = 5878
v = 0 - 8090
point = 0
while point <= 5:
    shifted = x + 20005
    rounded = shifted // 10
    a = rounded - 2000
    shifted = y + 20005
    rounded = shifted // 10
    b = rounded - 2000
    print(a)
    print(b)
    factor = u * 16180
    shifted = 200005000 - factor
    rounded = shifted // 10000
    nextx = rounded - 20000
    nextx = nextx - x
    factor = v * 16180
    shifted = 200005000 - factor
    rounded = shifted // 10000
    nexty = rounded - 20000
    nexty = nexty - y
    x = u
    y = v
    u = nextx
    v = nexty
    point = point + 1`,
};
