// The least significant bit is the next result of the step sensor.
// Each tape ends with sufficient successes to climb one level.
import { lookup, select } from './packed.mjs';
const tapes = ['1', '011', '0010111', '010100111', '00000111111'];
const samples = tapes.map((s) => Number.parseInt([...s].reverse().join(''), 2));
function attempts(tape) {
  let count = 0;
  function climb() {
    if (tape[count++] === '0') {
      climb();
      climb();
    }
  }
  climb();
  return count;
}
export const stairs = {
  pageid: 2720,
  revision: 417647,
  expected: tapes.map(attempts),
  js: `function stepUp(tape) {
  let pending = 1;
  let calls = 0;
  while (pending > 0) {
    let success = tape % 2;
    tape = Math.trunc(tape / 2);
    calls++;
    pending--;
    if (success === 0) { pending += 2; }
  }
  return calls;
}
for (let sample = 0; sample < ${samples.length}; sample++) {
  let packed = 0;
  ${select('sample', samples).replaceAll('\n', '\n  ')}
  let attempts = stepUp(packed);
  console.log(attempts);
}`,
  python: `sample = 0
while sample < ${samples.length}:
    packed = 0
    ${lookup('sample', samples).replaceAll('\n', '\n    ')}
    level = 0
    steps = 0
    while level < 1:
        up = packed % 2
        packed = packed // 2
        delta = up * 2
        rise = delta - 1
        level = level + rise
        steps = steps + 1
    print(steps)
    sample = sample + 1`,
};
