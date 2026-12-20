import { sequence } from './primes.mjs';

const groups = [
  { A: [1, 2, 3] },
  { A: [1, 'B', 2], B: [3, 4] },
  { A: [1, 'D', 'D'], D: [6, 7, 8] },
  { A: [1, 'B', 'C'], B: [3, 4], C: [5, 'B'] },
];
function spin(wheels) {
  const next = {};
  function read(name) {
    const wheel = wheels[name];
    const index = next[name] ?? 0;
    next[name] = (index + 1) % wheel.length;
    const item = wheel[index];
    return typeof item === 'string' ? read(item) : item;
  }
  return sequence(20).map(() => read('A'));
}
export const wheels = {
  pageid: 12578,
  revision: 418328,
  expected: groups.flatMap(spin),
  // Rotate the packed wheels on every read. Zero names B and nine
  // names C. For the third group the shared lower wheel is D.
  js: `for (let sample = 0; sample < 4; sample++) {
  let a = 321;
  let b = 43;
  let c = 5;
  let scale = 10;
  if (sample === 1) {
    a = 201;
  }
  if (sample === 2) {
    a = 1;
    b = 876;
    scale = 100;
  }
  if (sample === 3) {
    a = 901;
  }
  for (let i = 0; i < 20; i++) {
    let value = a % 10;
    a = Math.trunc(a / 10) + 100 * value;
    if (value === 9) {
      value = c % 10;
      c = Math.trunc(c / 10) + 10 * value;
    }
    if (value === 0) {
      value = b % 10;
      b = Math.trunc(b / 10) + scale * value;
    }
    console.log(value);
  }
}`,
  // The cycle count tells us how many times a subordinate wheel
  // has been read. Every two visits to C cause one extra read of B.
  python: `sample = 0
while sample < 4:
    i = 0
    while i < 20:
        cycle = i // 3
        slot = i % 3
        value = slot + 1
        if sample == 1:
            if slot == 1:
                turn = cycle % 2
                value = turn + 3
            if slot == 2:
                value = 2
        if sample == 2:
            if slot > 0:
                turn = cycle * 2
                turn = turn + slot
                turn = turn - 1
                turn = turn % 3
                value = turn + 6
        if sample == 3:
            extra = cycle // 2
            visits = cycle + extra
            if slot == 1:
                turn = visits % 2
                value = turn + 3
            if slot == 2:
                value = 5
                pointer = cycle % 2
                if pointer == 1:
                    visits = visits + 1
                    turn = visits % 2
                    value = turn + 3
        print(value)
        i = i + 1
    sample = sample + 1`,
};
