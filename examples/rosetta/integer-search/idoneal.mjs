// Mark the whole arithmetic progression for each pair a,b independently
// of the per-candidate searches in the source programs.
const limit = 1848;
const suitable = Array.from({ length: limit }, (_, index) => index + 1);
for (let a = 1; 3 * a * a < limit; a++) {
  for (let b = a + 1; b * b + 2 * a * b < limit; b++) {
    for (let n = a * b + (a + b) * (b + 1); n <= limit; n += a + b) {
      suitable[n - 1] = 0;
    }
  }
}
export const idoneal = {
  pageid: 18180,
  revision: 419130,
  expected: suitable.filter(Boolean),
  js: `for (let n = 1; n <= ${limit}; n++) {
  let found = 0;
  let a = 1;
  while (3 * a * a < n) {
    let b = a + 1;
    while (b * b + 2 * a * b < n) {
      if ((n - a * b) % (a + b) === 0) {
        found = 1;
        b = n;
        a = n;
      }
      b++;
    }
    a++;
  }
  if (found === 0) {
    console.log(n);
  }
}`,
  python: `n = 1
while n <= ${limit}:
    keep = 1
    a = 1
    first = 3
    while first < n:
        square = a * a
        target = n + square
        factor = a + a
        factor = factor + 1
        bound = factor * factor
        while bound < target:
            residue = target % factor
            if residue == 0:
                keep = 0
                factor = target
                a = n
            factor = factor + 1
            bound = factor * factor
        a = a + 1
        first = a * a
        first = first * 3
    if keep == 1:
        print(n)
    n = n + 1`,
};
