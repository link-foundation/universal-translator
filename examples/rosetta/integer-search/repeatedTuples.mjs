// Pass one tuple at a time to a predicate. Stop at the first total of 7.
export const repeatedTuples = {
  pageid: 9496,
  revision: 420743,
  expected: [111, 112, 113, 121, 122, 123, 131, 132, 133],
  js: `function total(a, b, c) {
  return a + b + c;
}
let a = 1;
let b = 1;
let c = 1;
while (a <= 3) {
  console.log(100 * a + 10 * b + c);
  let sum = total(a, b, c);
  if (sum === 7) { a = 4; }
  c++;
  if (c === 4) {
    c = 1;
    b++;
    if (b === 4) {
      b = 1;
      a++;
    }
  }
}`,
  python: `index = 0
while index < 27:
    value = index
    weight = 1
    result = 0
    sum = 0
    while weight < 1000:
        residue = value % 3
        digit = residue + 1
        sum = sum + digit
        part = weight * digit
        result = result + part
        value = value // 3
        weight = weight * 10
    print(result)
    if sum == 7:
        index = 27
    index = index + 1`,
};
