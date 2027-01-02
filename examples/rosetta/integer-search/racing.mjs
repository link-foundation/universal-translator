// Winning time in tenths, then the horses in finishing order. For each
// horse give stones, pounds, gap to the previous horse in half lengths,
// filly indicator and allowance in pounds (negative for a setback).
const races = [
  [
    960,
    [
      [9, 0, 0, 0, 0],
      [8, 6, 4, 1, 4],
      [9, 4, 3, 0, -4],
    ],
  ],
  [
    964,
    [
      [8, 10, 0, 1, 0],
      [9, 3, 2, 0, 0],
      [9, 7, 6, 0, 4],
    ],
  ],
  [
    958,
    [
      [8, 4, 0, 0, 0],
      [8, 10, 3, 0, 3],
      [9, 5, 1, 1, 0],
    ],
  ],
  [958, [[8, 11, 0, 1, 0]]],
];

function times() {
  const results = [];
  for (const [winner, horses] of races) {
    let time = winner;
    for (const [stones, pounds, gap, filly, allowance] of horses) {
      time += gap;
      const load = (filly ? 123 : 126) - stones * 14 - pounds;
      results.push([results.length + 1, time + load - allowance]);
    }
  }
  return results.sort((a, b) => a[1] - b[1]).flat();
}

export const racing = {
  pageid: 13801,
  revision: 417374,
  expected: times(),
  // Select the next finisher by a stable minimum of time and horse number.
  js: `let previous = 0;
for (let rank = 1; rank <= 10; rank++) {
  let best = 100000;
  let clock = 0;
  for (let horse = 1; horse <= 10; horse++) {
    let load = 126;
    let carried = 126;
    let allowance = 0;
    if (horse === 1) { clock = 960; }
    if (horse === 2) {
      clock += 4;
      load = 123;
      carried = 118;
      allowance = 4;
    }
    if (horse === 3) {
      clock += 3;
      carried = 130;
      allowance = 0 - 4;
    }
    if (horse === 4) {
      clock = 964;
      load = 123;
      carried = 122;
    }
    if (horse === 5) {
      clock += 2;
      carried = 129;
    }
    if (horse === 6) {
      clock += 6;
      carried = 133;
      allowance = 4;
    }
    if (horse === 7) {
      clock = 958;
      carried = 116;
    }
    if (horse === 8) {
      clock += 3;
      carried = 122;
      allowance = 3;
    }
    if (horse === 9) {
      clock += 1;
      load = 123;
      carried = 131;
    }
    if (horse === 10) {
      clock = 958;
      load = 123;
      carried = 123;
    }
    const score = (clock + load - carried - allowance) * 100 + horse;
    if (score > previous) {
      if (score < best) { best = score; }
    }
  }
  console.log(best % 100);
  console.log(Math.trunc(best / 100));
  previous = best;
}`,
  // Packed columns hold half-length gaps and the original weights above
  // eight stone (in radix 100). Sweep the finish clock for ties.
  python: `clock = 950
placed = 0
while placed < 10:
    gaps = 130620340
    horse = 1
    time = 960
    loads = 10180614
    while horse <= 10:
        if horse == 4:
            time = 964
        if horse == 5:
            loads = 10042117
        if horse == 7:
            time = 958
        if horse == 9:
            loads = 1119
        if horse == 10:
            time = 958
        gap = gaps % 10
        gaps = gaps // 10
        time = time + gap
        old = loads % 100
        loads = loads // 100
        target = 14
        if horse == 2:
            target = 11
        if horse == 4:
            target = 11
        if horse > 8:
            target = 11
        adjusted = time + target
        adjusted = adjusted - old
        if horse == 2:
            adjusted = adjusted - 4
        if horse == 3:
            adjusted = adjusted + 4
        if horse == 6:
            adjusted = adjusted - 4
        if horse == 8:
            adjusted = adjusted - 3
        if adjusted == clock:
            print(horse)
            print(clock)
            placed = placed + 1
        horse = horse + 1
    clock = clock + 1`,
};
