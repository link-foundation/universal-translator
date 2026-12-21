import { lookup, select } from './packed.mjs';
const cases = [
  [-2, 2, 1],
  [-2, 2, 0],
  [-2, 2, -1],
  [-2, 2, 10],
  [2, -2, 1],
  [2, 2, 1],
  [2, 2, -1],
  [2, 2, 0],
  [0, 0, 0],
  [2, -2, -1],
];
const inputs = cases.map(
  ([start, stop, step]) => (start + 2) * 1000 + (stop + 2) * 100 + step + 1
);
const expected = [];
for (const [start, stop, step] of cases) {
  if (!step) {
    expected.push(-1);
    continue;
  }
  const count = Math.max(0, Math.ceil((stop - start) / step));
  expected.push(
    count,
    ...Array.from({ length: count }, (_, i) => start + i * step)
  );
}
export const rangeErrors = {
  pageid: 12077,
  revision: 419252,
  expected,
  js: `function lengthof(start, stop, step) {
 let size = 0;
 let current = start;
 if (step === 0) { size = 0 - 1; }
 while ((stop - current) * step > 0) {
  size++;
  current += step;
 }
 return size;
}
for (let sample = 0; sample < 10; sample++) {
 let packed = 0;
 ${select('sample', inputs)}
 let a = Math.trunc(packed / 1000) - 2;
 let b = Math.trunc(packed / 100) % 10 - 2;
 let increment = packed % 100 - 1;
 const count = lengthof(a, b, increment);
 console.log(count);
 for (let k = 0; k < count; k++) { console.log(a + increment * k); }
}`,
  python: `sample = 0
while sample < 10:
    packed = 0
    ${lookup('sample', inputs).replaceAll('\n', '\n    ')}
    high = packed // 1000
    rest = packed // 100
    middle = rest % 10
    low = packed % 100
    start = high - 2
    stop = middle - 2
    step = low - 1
    gap = stop - start
    width = step
    if step < 0:
        gap = start - stop
        width = 0 - step
    count = 0
    if width == 0:
        count = 0 - 1
    if width > 0:
        if gap > 0:
            limit = gap + width
            last = limit - 1
            count = last // width
    print(count)
    while count > 0:
        print(start)
        count = count - 1
        start = start + step
    sample = sample + 1`,
};
