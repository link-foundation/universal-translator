// Bit n represents n, including even values. Starting at 2p in
// the independent source also exercises repeated crossing-out.
export const sieve = {
  pageid: 580,
  revision: 420501,
  expected: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29],
  js: `let candidates = 1073741820;
let place = 4;
for (let n = 2; n <= 29; n++) {
  if (Math.trunc(candidates / place) % 2 === 1) {
    console.log(n);
    if (n * n <= 29) {
      let bit = 1;
      for (let i = 0; i < n; i++) {
        bit *= place;
      }
      for (let multiple = n * n; multiple <= 29; multiple += n) {
        if (Math.trunc(candidates / bit) % 2 === 1) {
          candidates -= bit;
        }
        if (multiple + n <= 29) {
          bit *= place;
        }
      }
    }
  }
  place *= 2;
}`,
  python: `marked = 0
prime = 2
place = 4
square = 4
while square <= 29:
    flag = marked // place
    flag = flag % 2
    if flag == 0:
        bit = place * place
        multiple = prime * 2
        while multiple <= 29:
            crossed = marked // bit
            crossed = crossed % 2
            if crossed == 0:
                marked = marked + bit
            multiple = multiple + prime
            if multiple <= 29:
                bit = bit * place
    prime = prime + 1
    square = prime * prime
    place = place * 2
value = 2
marked = marked // 4
while value <= 29:
    crossed = marked % 2
    if crossed == 0:
        print(value)
    marked = marked // 2
    value = value + 1`,
};
