// Reference enumerates selections with an explicit set of sums.
function enumerate(value) {
  const sums = new Set([0]);
  for (let d = 1; d < value; d++) {
    if (value % d === 0) {
      for (const n of [...sums]) {
        if (n + d < value) {
          sums.add(n + d);
        }
      }
    }
  }
  return sums.size === value;
}
const practicals = Array.from({ length: 333 }, (_, i) => i + 1).filter(
  enumerate
);

export const practical = {
  pageid: 13527,
  revision: 420876,
  expected: [...practicals, practicals.length, Number(enumerate(666))],
  js: `function covers(value) {
  let end = 0;
  let divisor = 1;
  let yes = 0;
  while (divisor < value) {
    if (divisor > end + 1) { divisor = value; }
    if (divisor < value) {
      if (value % divisor === 0) { end += divisor; }
    }
    if (end + 1 >= value) { divisor = value; }
    divisor++;
  }
  if (end + 1 >= value) { yes = 1; }
  return yes;
}
let count = 0;
for (let index = 1; index <= 334; index++) {
  let value = index;
  if (index === 334) { value = 666; }
  let yes = covers(value);
  if (index < 334) {
    if (yes === 1) {
      count++;
      console.log(index);
    }
  }
  if (index === 334) {
    console.log(count);
    console.log(yes);
  }
}`,
  python: `total = 0
n = 1
while n <= 666:
    gap = 1
    d = 1
    while d <= gap:
        if gap < n:
            rem = n % d
            if rem == 0:
                gap = gap + d
        if n <= gap:
            d = gap
        d = d + 1
    flag = 0
    if n <= gap:
        flag = 1
        if n < 666:
            total = total + 1
            print(n)
    if n == 666:
        print(total)
        print(flag)
    n = n + 1
    if n == 334:
        n = 666`,
};
