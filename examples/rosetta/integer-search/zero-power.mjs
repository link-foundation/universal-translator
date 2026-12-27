// Page 10023 asks for the observed value of 0 ** 0. The independent
// implementation computes integer powers as a product of n factors.
export const zeroPower = {
  pageid: 10023,
  revision: 418133,
  expected: [1],
  stdoutFormat: 'decimal-lines',
  js: `const factor = 0;
const degree = 0;
console.log(factor ** degree);`,
  python: `factor = 0
degree = 0
total = 1
while degree > 0:
    total = total * factor
    degree = degree - 1
print(total)`,
};
