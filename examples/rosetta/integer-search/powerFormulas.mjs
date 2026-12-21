// Interpolate the direct sums on 0..p+1 in the Newton basis.
// Multiplying each polynomial by 10! clears every k! in C(n,k).
function interpolate(p) {
  const scale = 3628800;
  const row = Array(p + 2).fill(0);
  let sums = [0];
  for (let n = 1; n <= p + 1; n++) {
    sums.push(sums.at(-1) + n ** p);
  }
  let basis = [scale];
  for (let k = 1; k <= p + 1; k++) {
    sums = sums.slice(1).map((value, index) => value - sums[index]);
    // C(n,k) = C(n,k-1) (n-k+1) / k
    basis = [...basis, 0].map(
      (value, index) => ((basis[index - 1] ?? 0) - (k - 1) * value) / k
    );
    for (const [degree, term] of basis.entries()) {
      row[degree] += sums[0] * term;
    }
  }
  return row
    .slice(1)
    .reverse()
    .flatMap((value) => {
      for (let d = 1; d <= scale; d++) {
        if ((value * d) % scale === 0) {
          return [(value * d) / scale, d];
        }
      }
      throw new Error('Unrepresentable coefficient');
    });
}

const names = 'abcdefghij'.split('');
export const powerFormulas = {
  pageid: 10893,
  revision: 416682,
  expected: Array.from({ length: 10 }, (_, p) => interpolate(p)).flat(),
  js: `${names.map((name) => `let ${name} = 0;`).join('\n')}
for (let p = 0; p < 10; p++) {
  let first = 2520;
${names
  .slice(1)
  .map(
    (name, i) => `  ${name} = Math.trunc(${names[i]} * p / ${i + 2});
  first = first - ${name};`
  )
  .reverse()
  .join('\n')}
  a = first;
  let degree = p + 1;
  while (degree > 0) {
    let value = a;
${names
  .slice(1)
  .map((name, i) => `    if (degree === ${i + 2}) { value = ${name}; }`)
  .join('\n')}
    let divisor = 2520;
    let rest = value;
    if (rest < 0) { rest = 0 - rest; }
    while (rest > 0) {
      const next = divisor % rest;
      divisor = rest;
      rest = next;
    }
    console.log(Math.trunc(value / divisor));
    console.log(Math.trunc(2520 / divisor));
    degree--;
  }
}`,
  python: `p = 0
while p < 10:
    choose = 1
    k = 0
    while k <= p:
        bernoulli = 0
        if k == 0:
            bernoulli = 2520
        if k == 1:
            bernoulli = 1260
        if k == 2:
            bernoulli = 420
        if k == 4:
            bernoulli = 0 - 84
        if k == 6:
            bernoulli = 60
        if k == 8:
            bernoulli = 0 - 84
        numerator = choose * bernoulli
        power = p - k
        degree = power + 1
        denominator = degree * 2520
        divisor = numerator
        if divisor < 0:
            divisor = 0 - divisor
        other = denominator
        while other > 0:
            residue = divisor % other
            divisor = other
            other = residue
        top = numerator // divisor
        bottom = denominator // divisor
        print(top)
        print(bottom)
        k = k + 1
        product = choose * power
        choose = product // k
    p = p + 1`,
};
