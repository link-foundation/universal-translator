// Check individual steps in JS. Python tests each even value before
// halving it and takes the next odd step immediately if needed.
export function trajectoryPrograms(count) {
  return {
    js: `let needed = ${count};
let n = 1;
while (needed > 0) {
  let value = 3 * n + 1;
  while (value > 1 && value % (2 * n) !== 0) {
    if (value % 2 === 0) {
      value = Math.trunc(value / 2);
    } else {
      value = 3 * value + 1;
    }
  }
  if (value > 1) {
    console.log(n);
    needed--;
  }
  n += 2;
}`,
    python: `target = ${count}
candidate = 1
while target > 0:
    path = candidate * 3
    path = path + 1
    while path > 1:
        residue = path % candidate
        if residue == 0:
            print(candidate)
            target = target - 1
            path = 2
        path = path // 2
        if path > 1:
            parity = path % 2
            if parity == 1:
                path = path * 3
                path = path + 1
    candidate = candidate + 2`,
  };
}

export const selfContained = {
  pageid: 21340,
  revision: 420890,
  expected: [1, 31, 83, 293, 347, 671],
  ...trajectoryPrograms(6),
};
