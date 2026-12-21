// A three-place unsigned octal type has range 0 through 777 octal.
export const octalCounter = {
  pageid: 7243,
  revision: 419838,
  expected: Array.from({ length: 512 }, (_, n) => Number(n.toString(8))),
  js: `let units = 0;
let eights = 0;
let high = 0;
let done = 0;
while (done === 0) {
  let digits = high * 100 + eights * 10 + units;
  console.log(digits);
  if (digits === 777) { done = 1; }
  if (done === 0) {
    units++;
    if (units === 8) {
      units = 0;
      eights++;
    }
    if (eights === 8) {
      eights = 0;
      high++;
    }
  }
}`,
  python: `word = 0
maximum = 511
while word <= maximum:
    value = word
    digits = 0
    place = 1
    while value > 0:
        digit = value % 8
        part = place * digit
        digits = digits + part
        place = place * 10
        value = value // 8
    print(digits)
    word = word + 1`,
};
