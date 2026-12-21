// A command encodes a heading in eighth turns and an axis distance.
// Every pen-down move prints a segment. A zero step restores east.
const expected = [];
function outline(points) {
  for (let i = 1; i < points.length; i++) {
    expected.push(...points[i - 1], ...points[i]);
  }
}
outline([
  [0, 0],
  [60, 0],
  [60, 60],
  [0, 60],
  [30, 90],
  [60, 60],
  [0, 60],
  [0, 0],
]);
for (const [i, n] of [2, 5, 4, 3].entries()) {
  const x = 100 + 25 * i;
  outline([
    [x, 0],
    [x, 20 * n],
    [x + 25, 20 * n],
    [x + 25, 0],
  ]);
}
outline([
  [200, 0],
  [100, 0],
]);
export const turtleHouse = {
  pageid: 13760,
  revision: 417625,
  expected,
  plot: { kind: 'segments' },
  js: `function command(size, bars, step) {
 let angle = 0;
 let distance = 0;
 if (bars === 0) {
  let directions = 6471420;
  for (let k = 0; k < step; k++) { directions = Math.trunc(directions / 10); }
  angle = directions % 10;
  if (step < 7) { distance = size; }
  if (angle % 2 === 1) { distance = Math.trunc(size / 2); }
 }
 if (bars > 0) {
  let data = bars;
  let packed = bars;
  let peak = 0;
  let count = 0;
  while (data > 0) {
   if (data % 10 > peak) { peak = data % 10; }
   data = Math.trunc(data / 10);
   count++;
  }
  if (step < count * 3) {
   for (let j = 0; j < Math.trunc(step / 3); j++) { packed = Math.trunc(packed / 10); }
   distance = Math.trunc(size * (packed % 10) / peak);
   angle = 2;
   if (step % 3 === 1) {
    angle = 0;
    distance = Math.trunc(size / count);
   }
   if (step % 3 === 2) { angle = 6; }
  }
  if (step === count * 3) {
   angle = 4;
   distance = size;
  }
 }
 return angle * 1000 + distance;
}
for (let drawing = 0; drawing < 2; drawing++) {
 let x = 0;
 let y = 0;
 let width = 60;
 let values = 0;
 let length = 8;
 if (drawing === 1) {
  x = 100;
  width = 100;
  values = 3452;
  length = 14;
 }
 for (let index = 0; index < length; index++) {
  const action = command(width, values, index);
  const heading = Math.trunc(action / 1000);
  const delta = action % 1000;
  if (delta > 0) {
   console.log(x);
   console.log(y);
   if (heading < 2) { x += delta; }
   if (heading === 7) { x += delta; }
   if (heading === 4) { x = x - delta; }
   if (heading === 1) { y += delta; }
   if (heading === 2) { y += delta; }
   if (heading > 5) { y = y - delta; }
   console.log(x);
   console.log(y);
  }
 }
}`,
  python: `x = 0
y = 0
side = 60
half = side // 2
step = 0
while step < 7:
    print(x)
    print(y)
    if step == 0:
        x = side
    if step == 1:
        y = side
    if step == 2:
        x = 0
    if step == 3:
        x = half
        y = side + half
    if step == 4:
        x = side
        y = side
    if step == 5:
        x = 0
    if step == 6:
        y = 0
    print(x)
    print(y)
    step = step + 1
data = 2543
left = 100
width = 100 // 4
while data > 0:
    value = data // 1000
    rest = data % 1000
    data = rest * 10
    scaled = value * 100
    top = scaled // 5
    right = left + width
    print(left)
    print(y)
    print(left)
    print(top)
    print(left)
    print(top)
    print(right)
    print(top)
    print(right)
    print(top)
    print(right)
    print(y)
    left = right
start = 100
print(left)
print(y)
print(start)
print(y)`,
};
