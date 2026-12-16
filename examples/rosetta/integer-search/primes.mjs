export const sequence = (size, start = 1) =>
  Array.from({ length: size }, (_, i) => i + start);

function primesBelow(limit) {
  const divisible = new Uint8Array(limit);
  for (let n = 2; n * n < limit; n++) {
    if (!divisible[n]) {
      for (let k = n * n; k < limit; k += n) {
        divisible[k] = 1;
      }
    }
  }
  return (n) => n > 1 && n < limit && !divisible[n];
}

export const prime = primesBelow(200 ** 3 + 2);

export const trialDivision = `function isPrime(value) {
  if (value < 2) {
    return 0;
  }
  for (let factor = 2; factor * factor <= value; factor++) {
    if (value % factor === 0) {
      return 0;
    }
  }
  return 1;
}

`;

// Mark composites by testing factors up to the square-root bound. A
// successful division stops the search. Every input here is greater than one.
export const composite = `factor = 2
square = 4
marked = 0
while square <= candidate:
    residue = candidate % factor
    if residue == 0:
        marked = 1
    factor = factor + 1
    if marked == 0:
        square = factor * factor
    if marked == 1:
        square = candidate + 1`;
export const indent = (s, levels = 1) =>
  s
    .split('\n')
    .map((line) => '    '.repeat(levels) + line)
    .join('\n');
