// For P=x³-px+q, the negatives of Euclidean remainders can be
// multiplied by 3 and 4p² respectively without changing their signs.
export const sturmCubics = {
  pageid: 22306,
  revision: 420899,
  expected: [-3, 1, 2, -2, 0, 2, 2],
  js: `for (let sample = 0; sample < 3; sample++) {
 let p = 7;
 let q = 6;
 if (sample === 1) {
  p = 4;
  q = 0;
 }
 if (sample === 2) {
  p = 1;
  q = 0 - 6;
 }
 const discriminant = 4 * p * p * p - 27 * q * q;
 let previous = 0;
 for (let x = 0 - 4; x <= 4; x++) {
  let changes = 0;
  let last = 0;
  for (let i = 0; i < 4; i++) {
   let value = x * (x * x - p) + q;
   if (i === 1) { value = 3 * x * x - p; }
   if (i === 2) { value = 2 * p * x - 3 * q; }
   if (i === 3) { value = discriminant; }
   if (value * last < 0) { changes++; }
   if (value !== 0) { last = value; }
  }
  if (changes < previous) { console.log(x); }
  previous = changes;
 }
}`,
  python: `sample = 0
while sample < 3:
    p = 7
    q = 6
    if sample == 1:
        p = 4
        q = 0
    if sample == 2:
        p = 1
        q = 0 - 6
    x = 0 - 4
    while x <= 4:
        square = x * x
        cube = square * x
        product = p * x
        partial = cube + q
        if partial == product:
            print(x)
        x = x + 1
    sample = sample + 1`,
};
