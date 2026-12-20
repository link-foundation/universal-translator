// Published reference columns, all with one fractional place.
const columns = [
  [
    1, 2, 3, 10300, 10301, 10302, 10303, 10200, 10201, 10202, 10203, 10100,
    10101, 10102, 10103, 10000,
  ].map((n) => 10 * n),
  [
    103, 102, 101, 100, 203, 202, 201, 200, 303, 302, 301, 300, 1030003,
    1030002, 1030001, 1030000,
  ].map((n) => 10 * n),
  [
    102, 100, 202, 200, 302, 300, 1030002, 1030000, 1030102, 1030100, 1030202,
    1030200, 1030302, 1030300, 1020002, 1020000,
  ],
  [
    2, 10300, 10302, 10200, 10202, 10100, 10102, 10000, 10002, 20300, 20302,
    20200, 20202, 20100, 20102, 20000,
  ],
];
const expected = columns.flatMap((column, k) =>
  column.flatMap((word, i) => {
    const n = (i + 1) * (k % 2 === 0 ? 1 : -1);
    return [word, k < 2 ? n : 0, k < 2 ? 0 : n];
  })
);
expected.push(columns[1][12] + columns[2][8], -13, 9);

export const quaterImaginary = {
  pageid: 11586,
  revision: 417382,
  expected,
  js: `for (let index = 0; index <= 64; index++) {
  let n = 1 + index % 16;
  if (Math.trunc(index / 16) % 2 === 1) {
    n = 0 - n;
  }
  let x = n;
  let y = 0;
  if (index > 31) {
    x = 0;
    y = n;
  }
  if (index === 64) {
    x = 0 - 13;
    y = 9;
  }
  let real = 0 - 2 * y;
  let imaginary = 2 * x;
  let word = 0;
  let place = 1;
  while (real * real + imaginary * imaginary > 0) {
    const digit = (real + 128) % 4;
    word += place * digit;
    place *= 10;
    const next = Math.trunc(imaginary / 2);
    imaginary = Math.trunc((digit - real) / 2);
    real = next;
  }
  console.log(word);
  while (place > 1) {
    place = Math.trunc(place / 10);
    const top = Math.trunc(word / place) % 10;
    const next = top - 2 * imaginary;
    imaginary = 2 * real;
    real = next;
  }
  console.log(Math.trunc(imaginary / 2));
  console.log(Math.trunc((0 - real) / 2));
}`,
  python: `column = 0
while column <= 4:
    limit = 16
    if column == 4:
        limit = 1
    i = 1
    while i <= limit:
        n = i
        sign = column % 2
        if sign == 1:
            n = 0 - i
        a = n
        b = 0
        if column > 1:
            a = 0
            b = n
        if column == 4:
            a = 0 - 13
            b = 9
        even = b * 2
        even = 0 - even
        odd = a
        word = 0
        place = 1
        k = 0
        while k < 4:
            low = even + 128
            high = odd + 128
            u = low % 4
            v = high % 4
            top = v * 10
            pair = top + u
            term = place * pair
            word = word + term
            place = place * 100
            rest = u - even
            even = rest // 4
            rest = v - odd
            odd = rest // 4
            k = k + 1
        print(word)
        weight = 1
        real = 0
        twice = 0
        while word > 0:
            low = word % 10
            shift = word // 10
            high = shift % 10
            x = high * weight
            y = low * weight
            real = real + x
            twice = twice - y
            factor = weight * 4
            weight = 0 - factor
            word = word // 100
        imag = twice // 2
        print(real)
        print(imag)
        i = i + 1
    column = column + 1`,
};
