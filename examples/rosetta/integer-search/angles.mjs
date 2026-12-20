import { lookup, pack, select } from './packed.mjs';

const sets = [
  [35, 1],
  [9, 18, 27, 36],
  [1, 2, 3],
];
const quadrant = Array.from({ length: 9 }, (_, i) => {
  const t = (i * Math.PI) / 18;
  return (
    Math.round(10000 * Math.cos(t)) + 10001 * Math.round(10000 * Math.sin(t))
  );
});
const setsPacked = sets.map((row) => pack(row, 37));
export const meanAngles = {
  pageid: 8829,
  revision: 420373,
  expected: [0, -1, 20],
  js: `for (let sample = 0; sample < 3; sample++) {
  let packed = 0;
  ${select('sample', setsPacked).replaceAll('\n', '\n  ')}
  let sequence = packed;
  let sx = 0;
  let sy = 0;
  let best = 0;
  let mean = 0 - 1;
  let candidate = 0;
  while (candidate < 36) {
    let angle = candidate;
    if (sequence > 0) {
      angle = sequence % 37;
    }
    const index = angle % 9;
    ${select('index', quadrant).replaceAll('\n', '\n    ')}
    let x = packed % 10001;
    let y = Math.trunc(packed / 10001);
    while (angle > 8) {
      const old = x;
      x = 0 - y;
      y = old;
      angle -= 9;
    }
    if (sequence === 0) {
      const dot = sx * x + sy * y;
      if (dot > best) {
        best = dot;
        mean = candidate * 10;
      }
      candidate++;
    }
    if (sequence > 0) {
      sx += x;
      sy += y;
      sequence = Math.trunc(sequence / 37);
    }
  }
  console.log(mean);
}`,
  python: `sample = 0
while sample < 3:
    packed = 0
    ${lookup('sample', setsPacked).replaceAll('\n', '\n    ')}
    sequence = packed
    x = 0
    y = 0
    candidate = 0
    mean = 0 - 1
    best = 0
    while candidate < 36:
        angle = candidate
        if sequence > 0:
            angle = sequence % 37
        turns = angle // 9
        steps = angle % 9
        u = 10000
        v = 0
        while steps > 0:
            a = u * 9848
            b = v * 1736
            c = v * 9848
            d = u * 1736
            p = a - b
            q = c + d
            u = p // 10000
            v = q // 10000
            steps = steps - 1
        if turns > 1:
            u = 0 - u
            v = 0 - v
        if turns == 4:
            u = 0 - u
            v = 0 - v
        swap = turns % 2
        if swap == 1:
            old = u
            u = 0 - v
            v = old
        if sequence == 0:
            p = x * u
            q = y * v
            score = p + q
            if score > best:
                best = score
                mean = candidate * 10
            candidate = candidate + 1
        if sequence > 0:
            x = x + u
            y = y + v
            sequence = sequence // 37
    print(mean)
    sample = sample + 1`,
};
