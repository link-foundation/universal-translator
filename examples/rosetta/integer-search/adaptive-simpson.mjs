import { lookup, select } from './packed.mjs';

const samples = Array.from({ length: 17 }, (_, i) =>
  Math.round(10000000 * Math.sin(i / 16))
);

export const adaptiveSimpson = {
  pageid: 12093,
  narrowRocqState: true,
  revision: 420864,
  expected: [Math.round((1 - Math.cos(1)) * 1000000)],
  js: `let start = 0;
let width = 16;
let total = 0;
while (start < 16) {
  let fine = 0;
  let coarse = 0;
  for (let k = 0; k < 5; k++) {
    const node = start + Math.trunc(k * width / 4);
    let packed = 0;
    ${select('node', samples).replaceAll('\n', '\n    ')}
    if (k % 2 === 0) {
      fine += packed;
      coarse += packed;
    }
    if (k % 2 === 1) {
      fine += 4 * packed;
    }
    if (k === 2) {
      fine += packed;
      coarse += 3 * packed;
    }
  }
  const delta = fine - 2 * coarse;
  let error = delta;
  if (delta < 0) {
    error = 0 - delta;
  }
  if (error <= 1080) {
    const adjusted = fine + Math.trunc(delta / 15);
    total += adjusted * Math.trunc(width / 4);
    start += width;
    while (start % (width * 2) === 0) {
      width *= 2;
    }
  }
  if (error > 1080) {
    width = Math.trunc(width / 2);
  }
}
console.log(Math.trunc((total + 240) / 480));`,
  python: `stack = 1
total = 0
while stack > 0:
    item = stack % 8
    stack = stack // 8
    level = 1
    step = 4
    next = 2
    while next <= item:
        level = next
        step = step // 2
        next = next * 2
    column = item - level
    origin = column * 4
    i = 0
    ends = 0
    inner = 0
    middle = 0
    while i < 5:
        place = origin + i
        node = place * step
        packed = 0
        ${lookup('node', samples).replaceAll('\n', '\n        ')}
        odd = i % 2
        if odd == 1:
            inner = inner + packed
        if i == 2:
            middle = packed
        if i == 0:
            ends = ends + packed
        if i == 4:
            ends = ends + packed
        i = i + 1
    a = inner * 4
    b = middle * 6
    c = a - b
    magnitude = ends - c
    if magnitude > 1080:
        tail = stack * 64
        left = item * 2
        right = left + 1
        high = right * 8
        pair = high + left
        stack = tail + pair
    if magnitude <= 1080:
        twice = middle * 2
        sum = a + twice
        sum = sum + ends
        correction = magnitude // 15
        sum = sum - correction
        term = sum * step
        total = total + term
total = total + 240
answer = total // 480
print(answer)`,
};
