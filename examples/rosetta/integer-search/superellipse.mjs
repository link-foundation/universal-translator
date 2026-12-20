// Compare t² sqrt(t) with doubled coordinates. Testing odd values
// for the second coordinate rounds its true value to the nearest pixel.
const expected = [];
for (let i = 0; i < 128; i++) {
  const sector = Math.floor(i / 16);
  const x = 10 * (sector % 2 ? 15 - (i % 16) : i % 16);
  const y = Math.round((200 ** 2.5 - x ** 2.5) ** 0.4);
  const [a, b] = sector % 4 === 0 || sector % 4 === 3 ? [x, y] : [y, x];
  expected.push((i < 64 ? a : -a) || 0, (i < 32 || i >= 96 ? b : -b) || 0);
}
expected.push(0, 200);
export const superellipse = {
  pageid: 10845,
  revision: 419377,
  expected,
  plot: { kind: 'path' },
  js: `for (let i = 0; i <= 128; i++) {
 const sector = Math.trunc(i / 16);
 let x = i % 16;
 if (sector % 2 === 1) { x = 15 - x; }
 x *= 10;
 let lower = 0;
 let upper = 201;
 let target = 1280000000;
 let t = 2 * x;
 let phase = 0;
 let mid = 0;
 while (upper - lower > 1) {
  let a = 0;
  let b = 8001;
  while (b - a > 1) {
   const root = Math.trunc((a + b) / 2);
   if (root * root <= 160000 * t) { a = root; }
   if (root * root > 160000 * t) { b = root; }
  }
  const value = t * t * a;
  if (phase === 1) {
   if (value <= target) { lower = mid; }
   if (value > target) { upper = mid; }
  }
  if (phase === 0) { target = target - value; }
  phase = 1;
  mid = Math.trunc((lower + upper) / 2);
  t = 2 * mid - 1;
 }
 let y = lower;
 if (Math.trunc((sector + 1) / 2) % 2 === 1) {
  y = x;
  x = lower;
 }
 if (i > 63) { x = 0 - x; }
 if (i > 31) {
  if (i < 96) { y = 0 - y; }
 }
 console.log(x);
 console.log(y);
}`,
  python: `i = 0
while i <= 128:
    pos = i % 32
    if pos > 15:
        pos = 31 - pos
    x = pos * 10
    y = 200
    t = x * 2
    stage = 0
    target = 1280000000
    while stage < 2:
        radicand = t * 160000
        root = 8001
        limit = 8000
        while limit < root:
            root = limit
            if root > 0:
                quotient = radicand // root
                total = quotient + root
                limit = total // 2
        square = t * t
        value = square * root
        if stage == 1:
            if value <= target:
                stage = 2
            if value > target:
                y = y - 1
        if stage == 0:
            target = target - value
            stage = 1
        t = y * 2
        t = t - 1
    group = i % 64
    if group > 15:
        if group < 48:
            tmp = y
            y = x
            x = tmp
    if i > 63:
        x = 0 - x
    if i > 31:
        if i < 96:
            y = 0 - y
    print(x)
    print(y)
    i = i + 1`,
};
