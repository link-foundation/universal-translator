// An order-three right triangle rendered through the RGB index writer.
export const sierpinski = {
  pageid: 6957,
  revision: 419368,
  expected: Array.from({ length: 64 }, (_, i) =>
    ((i % 8) & Math.floor(i / 8)) === 0 ? 7 : 0
  ),
  js: `for (let y = 0; y < 8; y++) {
  for (let x = 0; x < 8; x++) {
    let a = x;
    let b = y;
    let pixel = 7;
    for (let level = 0; level < 3; level++) {
      if (a % 2 + b % 2 === 2) {
        pixel = 0;
      }
      a = Math.trunc(a / 2);
      b = Math.trunc(b / 2);
    }
    console.log(pixel);
  }
}`,
  // Pascal triangle parity along anti-diagonals.
  python: `row = 0
while row < 8:
    column = 0
    choose = 1
    while column < 8:
        bit = choose % 2
        pixel = bit * 7
        print(pixel)
        column = column + 1
        upper = row + column
        product = choose * upper
        choose = product // column
    row = row + 1`,
};
