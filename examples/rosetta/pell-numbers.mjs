// Rosetta Code 14192. Use exact integers until printing the small ratios.
// Fixed Miller–Rabin bases screen candidates without proving primality.
function probablePrime(n) {
  if (n < 2n) {
    return false;
  }
  if (n % 2n === 0n) {
    return n === 2n;
  }
  let odd = n - 1n;
  let power = 0;
  while (odd % 2n === 0n) {
    odd /= 2n;
    power++;
  }
  for (const base of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n]) {
    if (base >= n) {
      break;
    }
    let x = 1n;
    let factor = base;
    for (let e = odd; e > 0n; e /= 2n) {
      if (e % 2n === 1n) {
        x = (x * factor) % n;
      }
      factor = (factor * factor) % n;
    }
    if (x === 1n) {
      continue;
    }
    for (let r = 1; r < power && x !== n - 1n; r++) {
      x = (x * x) % n;
    }
    if (x !== n - 1n) {
      return false;
    }
  }
  return true;
}

export function pellExamples() {
  const terms = [0n, 1n];
  const indices = [];
  // OEIS A096650 places the tenth prime term at P(89).
  while (terms.length <= 89) {
    const i = terms.length;
    const next = 2n * terms[i - 1] + terms[i - 2];
    terms.push(next);
    if (probablePrime(next)) {
      indices.push(i);
    }
  }
  if (indices.length !== 10) {
    throw new Error('Expected ten prime candidates through P(89)');
  }

  const pell = terms.slice(0, 10);
  const lucas = pell.map((value, i) => 2n * (terms[i + 1] - value));
  const ratios = pell.map((value, i) => [value + terms[i + 1], terms[i + 1]]);
  const nsw = pell.map((_, i) => terms[2 * i] + terms[2 * i + 1]);
  const triples = [];
  let sum = 0n;
  for (let i = 1; i <= 21; i++) {
    // The shorter leg excludes the hypotenuse from the partial sum.
    if (i >= 3 && i % 2 === 1) {
      triples.push([sum, sum + 1n, terms[i]]);
    }
    sum += terms[i];
  }
  const primes = indices.map((i) => terms[i]);
  return { pell, lucas, ratios, primes, indices, nsw, triples };
}

if (import.meta.main) {
  const { pell, lucas, ratios, primes, indices, nsw, triples } = pellExamples();
  console.log('Pell', pell.join(' '));
  console.log('Pell-Lucas', lucas.join(' '));
  console.log('Approximations to √2');
  for (const [a, b] of ratios) {
    console.log(`${a}/${b}`, (Number(a) / Number(b)).toFixed(12));
  }
  console.log('Probable Pell primes', primes.join(' '));
  console.log('Indices', indices.join(' '));
  console.log('Newman-Shank-Williams', nsw.join(' '));
  console.log('Near-isosceles right triangles');
  for (const triple of triples) {
    console.log(triple.join(' '));
  }
}
