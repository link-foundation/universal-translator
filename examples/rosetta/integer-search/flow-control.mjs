// The same non-local paths can be expressed with structured jumps or
// with an explicit instruction pointer. The output shows each transfer.
export const flowControl = {
  pageid: 273,
  revision: 420339,
  expected: [1, 2, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2, 0],
  js: `let value = 0;
while (true) {
  console.log(1);
  value++;
  console.log(2);
  if (value === 5) {
    break;
  }
  if (value % 2 !== 0) {
    continue;
  }
  console.log(3);
}
console.log(0);`,
  python: `label = 1
value = 0
while label != 0:
    print(label)
    entry = label
    if entry == 1:
        value = value + 1
        label = 2
    if entry == 2:
        label = 1
        parity = value % 2
        if parity == 0:
            label = 3
        if value == 5:
            label = 0
    if entry == 3:
        label = 1
print(label)`,
};
