// Coefficients in ascending powers starting at n^1, with a shared
// denominator of 2520. Integrating p times the previous polynomial
// determines all higher coefficients. Its value at n=1 fixes the first.
const names = 'abcdefghij'.split('');
function powerSums() {
  let row = [];
  const output = [];
  for (let p = 0; p < 10; p++) {
    const higher = row.map((value, i) => (value * p) / (i + 2));
    row = [2520 - higher.reduce((sum, n) => sum + n, 0), ...higher];
    output.push(...row);
  }
  return output;
}
export const faulhaber = {
  pageid: 11662,
  revision: 418656,
  expected: powerSums(),
  js: `for (let p = 0; p < 10; p++) {
  for (let degree = 1; degree <= p + 1; degree++) {
    const index = p + 1 - degree;
    let bernoulli = 0;
    if (index === 0) {
      bernoulli = 2520;
    }
    if (index === 1) {
      bernoulli = 1260;
    }
    if (index === 2) {
      bernoulli = 420;
    }
    if (index === 4) {
      bernoulli = 0 - 84;
    }
    if (index === 6) {
      bernoulli = 60;
    }
    if (index === 8) {
      bernoulli = 0 - 84;
    }
    let choose = 1;
    for (let step = 1; step <= index; step++) {
      choose = Math.trunc(choose * (p + 2 - step) / step);
    }
    console.log(Math.trunc(choose * bernoulli / (p + 1)));
  }
}`,
  python: `${names.map((name) => `${name} = 0`).join('\n')}
power = 0
while power < 10:
    first = 2520
${names
  .slice(1)
  .map(
    (name, i) => `    term = ${names[i]} * power
    ${name} = term // ${i + 2}
    first = first - ${name}`
  )
  .reverse()
  .join('\n')}
    a = first
    print(a)
${names
  .slice(1)
  .map(
    (name, i) => `    if power > ${i}:
        print(${name})`
  )
  .join('\n')}
    power = power + 1`,
};
