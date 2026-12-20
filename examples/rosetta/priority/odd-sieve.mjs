// Odd composites are addressed by floor(value/2). Each program
// receives an exclusive bound and shares the standalone sieve below.
const sieve = {
  javascript: `  const half = Math.floor(limit / 2);
  const marked = new Array(half + 1).fill(0);
  marked[0] = 1;
  let p = 3;
  while (p * p < limit) {
    const index = Math.floor(p / 2);
    if (marked[index] === 0) {
      let k = Math.floor(p * p / 2);
      while (k < half) {
        marked[k] = 1;
        k += p;
      }
    }
    p += 2;
  }`,
  python: `    half = limit // 2
    marked = [0] * (half + 1)
    marked[0] = 1
    p = 3
    while p * p < limit:
        index = p // 2
        if marked[index] == 0:
            k = p * p // 2
            while k < half:
                marked[k] = 1
                k += p
        p += 2`,
  go: `  half := limit / 2
  marked := make([]int, half + 1)
  marked[0] = 1
  p := 3
  for p * p < limit {
    index := p / 2
    if marked[index] == 0 {
      k := p * p / 2
      for k < half {
        marked[k] = 1
        k += p
      }
    }
    p += 2
  }`,
  rust: `  let half = limit / 2;
  let mut marked = vec![0; (half + 1) as usize];
  marked[(0) as usize] = 1;
  let mut p = 3;
  while p * p < limit {
    let index = p / 2;
    if marked[(index) as usize] == 0 {
      let mut k = p * p / 2;
      while k < half {
        marked[(k) as usize] = 1;
        k += p;
      }
    }
    p += 2;
  }`,
};
// Use one entry per pair of odd candidates in the JavaScript source.
// The lower bit marks 4k+1 and the upper bit marks 4k+3. This keeps
// even the millionth prime below PHP's 2^22 packed array boundary.
// The other three sources use one entry per odd integer.
const packed = `  const half = Math.floor(limit / 2);
  const marked = new Array(Math.floor(half / 2) + 1).fill(0);
  marked[0] = 1;
  let p = 3;
  while (p * p < limit) {
    const flags = marked[Math.floor(p / 4)];
    if ((p % 4 === 1 && flags % 2 === 0) || (p % 4 === 3 && flags < 2)) {
      let k = p * p;
      while (k < limit) {
        const index = Math.floor(k / 4);
        const bits = marked[index];
        if (k % 4 === 1 && bits % 2 === 0) marked[index] = bits + 1;
        if (k % 4 === 3 && bits < 2) marked[index] = bits + 2;
        k += 2 * p;
      }
    }
    p += 2;
  }`;

export function withPackedSieve(sources) {
  return withSieve(sources, { ...sieve, javascript: packed });
}

export function withSieve(sources, prelude = sieve) {
  const result = { ...sources };
  for (const [language, code] of Object.entries(prelude)) {
    const [signature, ...rest] = sources[language].split('\n');
    result[language] = [signature, code, ...rest].join('\n');
  }
  return result;
}
// Independent prime table via Euler's linear sieve. Every composite
// is visited once with its smallest prime divisor.
export function table(limit) {
  const least = new Uint32Array(limit);
  const primes = [];
  for (let n = 2; n < limit; n++) {
    if (!least[n]) {
      least[n] = n;
      primes.push(n);
    }
    for (const p of primes) {
      if (p > least[n] || p * n >= limit) {
        break;
      }
      least[p * n] = p;
    }
  }
  return { primes, isPrime: (n) => n >= 2 && least[n] === n };
}
