import { pack } from './packed.mjs';
// Transition columns: automatic, deposit, quit, select, refund, remove.
// Zero is the absent edge. The first state is ready and the last is exit.
const transitions = [
  [0, 2, 5, 0, 0, 0],
  [0, 0, 0, 3, 4, 0],
  [0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0],
];
const signals = [1, 4, 3, 1, 3, 5, 2];
const table = transitions.map((row) => pack(row, 10));

export const vending = {
  pageid: 11728,
  revision: 412552,
  expected: [1, 2, 4, 1, 1, 2, 3, 1, 5],
  js: `let events = ${pack(signals, 10)};
let state = 1;
console.log(state);
while (state !== 5) {
  let row = 0;
  ${table.map((v, i) => `if (state === ${i + 1}) { row = ${v}; }`).join('\n  ')}
  let edge = row % 10;
  if (edge === 0) {
    let signal = events % 10;
    events = Math.trunc(events / 10);
    for (let column = 0; column < signal; column++) {
      row = Math.trunc(row / 10);
    }
    edge = row % 10;
  }
  if (edge > 0) { state = edge; }
  console.log(state);
}`,
  python: `queue = ${Number(signals.join(''))}
power = 1000000
mode = 1
print(mode)
while power > 0:
    event = queue // power
    queue = queue % power
    power = power // 10
    old = mode
    if old == 1:
        if event == 1:
            mode = 2
        if event == 2:
            mode = 5
    if old == 2:
        if event == 3:
            mode = 3
        if event == 4:
            mode = 4
    if old == 3:
        if event == 5:
            mode = 1
    print(mode)
    if mode == 4:
        mode = 1
        print(mode)`,
};
