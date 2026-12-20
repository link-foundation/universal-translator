// Store phi(x,a) + a - 1 until p[a+1]^2 exceeds x. Then it is
// already pi(x). All needed x are small integers or quotients of n.
export const legendre = {
  pageid: 13774,
  revision: 416610,
  name: 'legendre',
  inputs: [
    0, 1, 2, 3, 4, 8, 9, 10, 24, 25, 26, 49, 100, 1000, 10000, 100000, 1000000,
    10000000, 100000000, 1000000000,
  ].map((n) => [n]),
  expected: [
    0, 0, 1, 2, 2, 4, 4, 4, 9, 9, 9, 15, 25, 168, 1229, 9592, 78498, 664579,
    5761455, 50847534,
  ],
  javascript: `function legendre(n) {
  if (n < 2) return 0;
  let root = 1;
  while ((root + 1) * (root + 1) <= n) root++;
  const small = new Array(root + 1).fill(0);
  const large = new Array(root + 1).fill(0);
  for (let k = 1; k <= root; k++) {
    small[k] = k - 1;
    large[k] = Math.floor(n / k) - 1;
  }
  for (let p = 2; p <= root; p++) {
    const prior = small[p - 1];
    if (small[p] > prior) {
      const square = p * p;
      for (let d = 1; d <= root; d++) {
        const x = Math.floor(n / d);
        if (x < square) break;
        let count = 0;
        if (d * p <= root) {
          count = large[d * p];
        } else {
          count = small[Math.floor(x / p)];
        }
        large[d] = large[d] - count + prior;
      }
      let v = root;
      while (v >= square) {
        small[v] = small[v] - small[Math.floor(v / p)] + prior;
        v--;
      }
    }
  }
  return large[1];
}`,
  python: `def legendre(n):
    if n <= 1:
        return 0
    size = 1
    while size * size <= n:
        size += 1
    border = size - 1
    slots = border + n // size
    values = [0] * (slots + 1)
    counts = [0] * (slots + 1)
    for i in range(1, slots + 1):
        x = i
        if i >= size:
            x = n // (slots + 1 - i)
        values[i] = x
        counts[i] = x - 1
    for p in range(2, size):
        if counts[p] != counts[p - 1]:
            j = slots
            while values[j] >= p * p:
                q = values[j] // p
                if q > border:
                    q = slots + 1 - n // q
                counts[j] -= counts[q] - counts[p - 1]
                j -= 1
    return counts[slots]`,
  go: `func legendre(n int) int {
    if n < 2 {
        return 0
    }
    bound := 1
    for (bound+1)*(bound+1) <= n {
        bound++
    }
    direct := make([]int, bound+1)
    quotient := make([]int, bound+1)
    for i := 1; i <= bound; i++ {
        quotient[i] = n/i - 1
        direct[i] = i - 1
    }
    seen := 0
    for factor := 2; factor <= bound; factor++ {
        if direct[factor] > seen {
            cutoff := n / factor / factor
            if cutoff > bound {
                cutoff = bound
            }
            for index := 1; index <= cutoff; index++ {
                divisor := index * factor
                if divisor > bound {
                    quotient[index] -= direct[n / divisor] - seen
                } else {
                    quotient[index] -= quotient[divisor] - seen
                }
            }
            pos := bound
            for pos >= factor * factor {
                direct[pos] -= direct[pos / factor] - seen
                pos--
            }
            seen++
        }
    }
    return quotient[1]
}`,
  rust: `fn legendre(n: i64) -> i64 {
    if n < 2 {
        return 0;
    }
    let mut m = 1;
    while m * m <= n {
        m += 1;
    }
    let high = n / m;
    let end = high + m;
    let mut sieve = vec![0; end as usize];
    for i in 1..high + 1 {
        sieve[i as usize] = n / i - 1;
    }
    for value in 1..m {
        sieve[(end - value) as usize] = value - 1;
    }
    let mut a = 0;
    for prime in 2..m {
        if sieve[(end-prime) as usize] > a {
            let mut j = 1;
            while j < end {
                let mut x = end - j;
                if j <= high {
                    x = n / j;
                }
                if x < prime * prime {
                    break;
                }
                let y = x / prime;
                let mut key = end - y;
                if y >= m {
                    key = n / y;
                }
                let removed = sieve[key as usize] - a;
                sieve[j as usize] -= removed;
                j += 1;
            }
            a += 1;
        }
    }
    return sieve[1];
}`,
};
