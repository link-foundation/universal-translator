// Treat each operand as a single bit. The result contains AND, OR,
// NOT of the first operand and XOR, from high to low bit.
export const logicalOperations = {
  pageid: 653,
  revision: 418077,
  expected: [0, 1, 2, 3].map((n) => {
    const a = Boolean(n & 2);
    const b = Boolean(n & 1);
    return (
      8 * Number(a && b) + 4 * Number(a || b) + 2 * Number(!a) + Number(a !== b)
    );
  }),
  js: `function logical(a, b) {
  return 8 * a * b + 4 * (a + b - a * b) + 2 * (1 - a) + (a + b) % 2;
}
for (let a = 0; a < 2; a++) {
  for (let b = 0; b < 2; b++) {
    console.log(logical(a, b));
  }
}`,
  python: `index = 0
while index < 4:
    first = index // 2
    second = index % 2
    count = first + second
    flags = 0
    if count == 2:
        flags = flags + 8
    if count > 0:
        flags = flags + 4
    if first == 0:
        flags = flags + 2
    if first != second:
        flags = flags + 1
    print(flags)
    index = index + 1`,
};

// False, maybe, true in order on each axis. Each row transcribes NOT a,
// AND, OR, implication, equivalence and the complement of equivalence.
export const ternaryLogic = {
  pageid: 7687,
  revision: 411890,
  expected: [
    [2, 0, 0, 2, 2, 0],
    [2, 0, 1, 2, 1, 1],
    [2, 0, 2, 2, 0, 2],
    [1, 0, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1],
    [1, 1, 2, 2, 1, 1],
    [0, 0, 2, 0, 0, 2],
    [0, 1, 2, 1, 1, 1],
    [0, 2, 2, 2, 2, 0],
  ].flat(),
  js: `for (let a = 0; a < 3; a++) {
  for (let b = 0; b < 3; b++) {
    let both = a;
    let either = b;
    if (b < a) {
      both = b;
      either = a;
    }
    let forward = 2 - a;
    if (b > forward) {
      forward = b;
    }
    let backward = 2 - b;
    if (a > backward) {
      backward = a;
    }
    let same = forward;
    if (backward < same) {
      same = backward;
    }
    console.log(2 - a);
    console.log(both);
    console.log(either);
    console.log(forward);
    console.log(same);
    console.log(2 - same);
  }
}`,
  python: `index = 0
while index < 9:
    a = index // 3
    a = a - 1
    b = index % 3
    b = b - 1
    lower = a
    if b < a:
        lower = b
    inverse = 0 - a
    implies = b
    if inverse > b:
        implies = inverse
    digit = inverse + 1
    print(digit)
    digit = lower + 1
    print(digit)
    digit = a + b
    digit = digit - lower
    digit = digit + 1
    print(digit)
    digit = implies + 1
    print(digit)
    both = a * b
    digit = 1 + both
    print(digit)
    digit = 1 - both
    print(digit)
    index = index + 1`,
};
