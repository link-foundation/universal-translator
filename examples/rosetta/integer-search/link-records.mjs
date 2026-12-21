// Use a decimal field for each mutable address. Zero is null and
// positive addresses index the list arena. In the reference the
// remaining high digits hold the payload.
export const singleNode = {
  pageid: 458,
  revision: 418470,
  expected: [42, 0, 42, 2, 17, 0, 42, 0],
  js: `function node(value, next) {
  return 10 * value + next;
}
let first = node(42, 0);
const second = 17 * 10;
console.log(Math.trunc(first / 10));
console.log(first % 10);
first = first - first % 10 + 2;
console.log(Math.trunc(first / 10));
console.log(first % 10);
console.log(Math.trunc(second / 10));
console.log(second % 10);
first -= first % 10;
console.log(Math.trunc(first / 10));
console.log(first % 10);`,
  // The other layout keeps two low digits for data. Reassign
  // only the high field when appending or unlinking a node.
  python: `first = 42
second = 17
value = first % 100
link = first // 100
print(value)
print(link)
address = 2
field = address * 100
first = field + value
value = first % 100
link = first // 100
print(value)
print(link)
value = second % 100
link = second // 100
print(value)
print(link)
first = first % 100
value = first % 100
link = first // 100
print(value)
print(link)`,
};

export const doubleNode = {
  pageid: 491,
  revision: 418483,
  expected: [42, 0, 0, 42, 1, 0, 42, 1, 3, 42, 0, 3, 42, 0, 0],
  js: `function node(value, previous, next) {
  return value * 100 + previous * 10 + next;
}
let middle = node(42, 0, 0);
for (let phase = 0; phase < 5; phase++) {
  if (phase === 1) {
    middle += (1 - Math.trunc(middle / 10) % 10) * 10;
  }
  if (phase === 2) {
    middle += 3 - middle % 10;
  }
  if (phase === 3) {
    middle -= Math.trunc(middle / 10) % 10 * 10;
  }
  if (phase === 4) {
    middle -= middle % 10;
  }
  console.log(Math.trunc(middle / 100));
  console.log(Math.trunc(middle / 10) % 10);
  console.log(middle % 10);
}`,
  python: `middle = 42
phase = 0
while phase < 5:
    if phase == 1:
        previous = 1
        field = previous * 100
        middle = middle + field
    if phase == 2:
        following = 3
        field = following * 1000
        middle = middle + field
    if phase == 3:
        address = middle // 1000
        field = address * 1000
        value = middle % 100
        middle = field + value
    if phase == 4:
        middle = middle % 1000
    data = middle % 100
    addresses = middle // 100
    left = addresses % 10
    right = addresses // 10
    print(data)
    print(left)
    print(right)
    phase = phase + 1`,
};
