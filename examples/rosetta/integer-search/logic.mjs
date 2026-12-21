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
