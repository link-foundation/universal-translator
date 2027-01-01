import assert from 'node:assert/strict';

// Vogel's equal-area spiral. Bound the accumulated rotation error against
// the analytic golden angle, independently of the fixed-point recurrence.
function flower() {
  const rows = [];
  let c = 10000;
  let s = 0;
  for (let i = 0; i < 500; i++) {
    const r = Math.floor(Math.sqrt(10000 * i));
    const x = Math.round((c * r) / 10000);
    const y = Math.round((s * r) / 10000);
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    assert.ok(
      Math.hypot(x - r * Math.cos(angle), y - r * Math.sin(angle)) < 37
    );
    rows.push(x, y);
    [c, s] = [
      Math.round((-7374 * c - 6755 * s) / 10000),
      Math.round((6755 * c - 7374 * s) / 10000),
    ];
  }
  return rows;
}
export const sunflower = {
  pageid: 12019,
  revision: 414535,
  expected: flower(),
  js: `let c = 10000;
let s = 0;
let r = 0;
for (let i = 0; i < 500; i++) {
  while ((r + 1) * (r + 1) <= i * 10000) { r++; }
  const x = Math.trunc((30005000 + r * c) / 10000) - 3000;
  const y = Math.trunc((30005000 + r * s) / 10000) - 3000;
  console.log(x);
  console.log(y);
  const next = Math.trunc((200005000 - 7374 * c - 6755 * s) / 10000) - 20000;
  s = Math.trunc((200005000 + 6755 * c - 7374 * s) / 10000) - 20000;
  c = next;
}`,
  // Jump between concentric circles by adding consecutive odd numbers.
  python: `limit = 0
square = 1
radius = 0
real = 10000
imag = 0
while limit < 5000000:
    while square <= limit:
        radius = radius + 1
        gap = radius + radius
        gap = gap + 1
        square = square + gap
    horizontal = radius * real
    horizontal = horizontal + 30005000
    horizontal = horizontal // 10000
    horizontal = horizontal - 3000
    vertical = radius * imag
    vertical = vertical + 30005000
    vertical = vertical // 10000
    vertical = vertical - 3000
    print(horizontal)
    print(vertical)
    diff = real - imag
    common = diff * 6755
    part = real * 14129
    left = common - part
    left = left + 200005000
    left = left // 10000
    real = left - 20000
    part = imag * 619
    top = common - part
    top = top + 200005000
    top = top // 10000
    imag = top - 20000
    limit = limit + 10000`,
};
