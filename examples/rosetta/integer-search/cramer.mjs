import { pack, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const rows = [
  [2, -1, 5, 1, -3],
  [3, 2, 2, -6, -32],
  [1, 3, 3, -1, -47],
  [5, -2, -3, 3, 49],
];
const names = [...'abcdefghijklmnop'];
const literal = (n) => (n < 0 ? `0 - ${-n}` : String(n));
const init = rows
  .flatMap((row, r) =>
    row
      .slice(0, 4)
      .map((value, c) => `  let ${names[4 * r + c]} = ${literal(value)};`)
  )
  .join('\n');
const replace = rows
  .map(
    (_, c) => `  if (column === ${c + 1}) {
${rows.map((row, r) => `    ${names[4 * r + c]} = ${literal(row[4])};`).join('\n')}
  }`
  )
  .join('\n');
const words = rows.map(
  (row) =>
    pack(
      row.slice(0, 4).map((x) => x + 8),
      16
    ) +
    (row[4] + 50) * 65536
);

export const cramer = {
  pageid: 10908,
  revision: 418302,
  expected: [2, -12, -4, 1],
  // Expand by pairs of columns from rows one and two. The six terms
  // contain complementary 2-by-2 minors from rows three and four.
  js: `let divisor = 1;
for (let column = 0; column <= 4; column++) {
${init}
${replace}
  let determinant = (a * f - b * e) * (k * p - l * o);
  determinant -= (a * g - c * e) * (j * p - l * n);
  determinant += (a * h - d * e) * (j * o - k * n);
  determinant += (b * g - c * f) * (i * p - l * m);
  determinant -= (b * h - d * f) * (i * o - k * m);
  determinant += (c * h - d * g) * (i * n - j * m);
  if (column === 0) {
    divisor = determinant;
  }
  if (column > 0) {
    console.log(Math.trunc(determinant / divisor));
  }
}`,
  // Generate each permutation by selecting an unused column by rank.
  // Skipping an odd number of unused columns reverses its sign.
  python: `replacement = 0
denominator = 1
while replacement <= 4:
    determinant = 0
    index = 0
    while index < 24:
        pool = 3210
        rank = index
        term = 1
        row = 0
        while row < 4:
            count = 4 - row
            skip = rank % count
            rank = rank // count
            odd = skip % 2
            if odd == 1:
                term = 0 - term
            place = 1
            while skip > 0:
                place = place * 10
                skip = skip - 1
            upper = pool // place
            column = upper % 10
            lower = pool % place
            upper = upper // 10
            upper = upper * place
            pool = lower + upper
${indent(lookup('row', words), 3)}
            target = column + 1
            value = packed // 65536
            value = value - 50
            if target != replacement:
                while column > 0:
                    packed = packed // 16
                    column = column - 1
                digit = packed % 16
                value = digit - 8
            term = term * value
            row = row + 1
        determinant = determinant + term
        index = index + 1
    if replacement == 0:
        denominator = determinant
    if replacement > 0:
        solution = determinant // denominator
        print(solution)
    replacement = replacement + 1`,
};
