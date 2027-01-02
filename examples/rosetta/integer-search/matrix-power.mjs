import { pack, select, lookup } from './packed.mjs';
import { scalars } from './text-rows.mjs';

// Infix expression grammar: matrix name, caret, decimal exponent digit.
// A = [[2,1],[1,1]], B = [[1,2],[3,1]]. Base-100 cells in the JS
// evaluator require all four entries in each product to be below 100.
const expressions = ['A^0', 'A^1', 'A^5', 'B^3'];
const forward = expressions.map((text) => pack(scalars(text), 128));
const backward = expressions.map((text) => pack(scalars(text).reverse(), 128));

export const matrixPower = {
  pageid: 961,
  revision: 418466,
  expected: [
    [1, 0, 0, 1],
    [2, 1, 1, 1],
    [89, 55, 55, 34],
    [19, 18, 27, 19],
  ].flat(),
  js: `function times(left, right) {
  let a = left % 100;
  let b = Math.trunc(left / 100) % 100;
  let c = Math.trunc(left / 10000) % 100;
  let d = Math.trunc(left / 1000000);
  let e = right % 100;
  let f = Math.trunc(right / 100) % 100;
  let g = Math.trunc(right / 10000) % 100;
  let h = Math.trunc(right / 1000000);
  let first = a * e + b * g + 100 * (a * f + b * h);
  let second = c * e + d * g + 100 * (c * f + d * h);
  return first + second * 10000;
}
function power(matrix, exponent) {
  let answer = 1000001;
  while (exponent > 0) {
    if (exponent % 2 === 1) {
      answer = times(answer, matrix);
    }
    exponent = Math.trunc(exponent / 2);
    if (exponent > 0) {
      matrix = times(matrix, matrix);
    }
  }
  return answer;
}
for (let index = 0; index < ${expressions.length}; index++) {
  let packed = 0;
${select('index', forward).replace(/^/gmu, '  ')}
  let name = packed % 128;
  let operator = Math.trunc(packed / 128) % 128;
  let exponent = Math.trunc(packed / 16384) - 48;
  let matrix = ${pack([2, 1, 1, 1], 100)};
  if (name === 66) {
    matrix = ${pack([1, 2, 3, 1], 100)};
  }
  if (operator === 94) {
    let result = power(matrix, exponent);
    for (let i = 0; i < 4; i++) {
      console.log(result % 100);
      result = Math.trunc(result / 100);
    }
  }
}`,
  // Read the expression from the right and multiply by the original
  // matrix once per unit of the exponent, starting with the identity.
  python: `index = 0
while index < ${expressions.length}:
    packed = 0
${lookup('index', backward).replace(/^/gmu, '    ')}
    digit = packed % 128
    exponent = digit - 48
    packed = packed // 128
    token = packed % 128
    symbol = packed // 128
    a = 2
    b = 1
    c = 1
    d = 1
    if symbol == 66:
        a = 1
        b = 2
        c = 3
    if token == 94:
        w = 1
        x = 0
        y = 0
        z = 1
        while exponent > 0:
            left = w * a
            right = x * c
            first = left + right
            left = w * b
            right = x * d
            x = left + right
            w = first
            left = y * a
            right = z * c
            first = left + right
            left = y * b
            right = z * d
            z = left + right
            y = first
            exponent = exponent - 1
        print(w)
        print(x)
        print(y)
        print(z)
    index = index + 1`,
};
