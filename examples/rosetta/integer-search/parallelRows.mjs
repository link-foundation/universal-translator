// Two decimal digits per character code. The programs emit one
// packed six-digit row for each simultaneous iteration.
export const parallelRows = {
  pageid: 2478,
  revision: 420010,
  expected: [976549, 986650, 996751],
  js: `let lower = 999897;
let upper = 676665;
let digits = 515049;
while (lower > 0) {
  if (upper > 0) {
    if (digits > 0) {
      let row = lower % 100 * 10000 + upper % 100 * 100 + digits % 100;
      console.log(row);
    }
  }
  lower = Math.trunc(lower / 100);
  upper = Math.trunc(upper / 100);
  digits = Math.trunc(digits / 100);
}`,
  python: `lower = 979899
upper = 656667
digits = 495051
place = 10000
while place > 0:
    left = lower // place
    first = left % 100
    center = upper // place
    second = center % 100
    right = digits // place
    last = right % 100
    high = first * 100
    prefix = high + second
    shift = prefix * 100
    row = shift + last
    print(row)
    place = place // 100`,
};
