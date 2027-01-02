// Rosetta Code page 14186. Both sequences start at index zero.
function sequence(first, count) {
  const terms = [first, 1n];
  for (let i = 2; i < count; i++) {
    terms.push(terms[i - 1] + 2n * terms[i - 2]);
  }
  return terms;
}

// The tenth prime occurs at J(31), so trial division through the square
// root takes fewer than 27,000 iterations even for the largest candidate.
function isPrime(n) {
  for (let d = 2n; d * d <= n; d++) {
    if (n % d === 0n) {
      return false;
    }
  }
  return n >= 2n;
}

export function jacobsthalNumbers() {
  const terms = sequence(0n, 32);
  return {
    numbers: terms.slice(0, 30),
    lucas: sequence(2n, 30),
    oblong: terms.slice(0, 20).map((n, i) => n * terms[i + 1]),
    primes: terms.filter(isPrime),
  };
}

if (import.meta.main) {
  const { numbers, lucas, oblong, primes } = jacobsthalNumbers();
  console.log('Jacobsthal numbers', numbers.join(' '));
  console.log('Jacobsthal-Lucas numbers', lucas.join(' '));
  console.log('Jacobsthal oblong numbers', oblong.join(' '));
  console.log('Jacobsthal primes', primes.join(' '));
}
