// Compare the prime-power decomposition to direct iteration on the
// requested modulus. An invertible recurrence returns to its first pair
// within at most m squared states, even for the singleton ring.
function reference([p, k = 1]) {
  const m = p ** k;
  let a = 0,
    b = 1 % m;
  for (let n = 1; n <= m * m; n++) {
    [a, b] = [b, (a + b) % m];
    if (a === 0 && b === 1 % m) {
      return n;
    }
  }
  throw new Error(`No return to the initial pair modulo ${m}`);
}

const range = Array.from({ length: 180 }, (_, i) => i + 1);
const primes = range.filter(
  (x) => x > 1 && !range.some((d) => d > 1 && d < x && x % d === 0)
);
const inputs = [
  ...primes.filter((p) => p < 15).map((p) => [p, 2]),
  ...primes.map((p) => [p, 1]),
  ...range.map((n) => [n]),
];

export const pisano = {
  pageid: 12768,
  revision: 418289,
  name: ['pisano_prime', 'pisano'],
  inputs,
  callees: inputs.map((args) =>
    args.length === 2 ? 'pisano_prime' : 'pisano'
  ),
  expected: inputs.map(reference),
  javascript: `function pisano_prime(p,k) {
  let m = 1;
  for (let i = 0; i < k; i++) {
    m *= p;
  }
  let x = 1;
  let y = 1;
  let steps = 1;
  while (x !== 0 || y !== 1) {
    const next = (x+y) % m;
    x = y;
    y = next;
    steps++;
  }
  return steps;
}

function pisano(m) {
  let value = m;
  let result = 1;
  let p = 2;
  while (value > 1) {
    let k = 0;
    while (value % p === 0) {
      value = Math.floor(value / p);
      k++;
    }
    if (k > 0) {
      const cycle = pisano_prime(p,k);
      let a = result;
      let b = cycle;
      while (b > 0) {
        const rem = a % b;
        a = b;
        b = rem;
      }
      result = Math.floor(result / a)*cycle;
    }
    p++;
  }
  return result;
}`,
  python: `def pisano_prime(p, k):
    modulus = p
    for i in range(1,k):
        modulus *= p
    previous = 1
    current = 1
    length = 1
    while previous != 0 or current != 1:
        saved = current
        current = (previous+current) % modulus
        previous = saved
        length += 1
    return length

def pisano(m):
    total = 1
    remaining = m
    candidate = 2
    while remaining > 1:
        if candidate*candidate > remaining:
            candidate = remaining
        if remaining % candidate == 0:
            power = 0
            while remaining % candidate == 0:
                remaining = remaining // candidate
                power += 1
            period = pisano_prime(candidate,power)
            a = period
            b = total
            while a != 0:
                tmp = b % a
                b = a
                a = tmp
            total = total * (period // b)
        candidate += 1
    return total`,
  go: `func pisano_prime(p int, k int) int {
    mod := 1
    for i := 0; i < k; i++ {
        mod *= p
    }
    first := 0
    second := 1
    count := 0
    for count == 0 || first != 0 || second != 1 {
        sum := first+second
        first = second
        second = sum % mod
        count++
    }
    return count
}

func pisano(m int) int {
    left := m
    result := 1
    factor := 2
    for left > 1 {
        exponent := 0
        for left % factor == 0 {
            exponent++
            left = left / factor
        }
        if exponent != 0 {
            d := pisano_prime(factor,exponent)
            x := d
            y := result
            for y != 0 {
                t := x % y
                x = y
                y = t
            }
            result = (d / x)*result
        }
        factor++
    }
    return result
}`,
  rust: `fn pisano_prime(p: i64, k: i64) -> i64 {
    let mut modulus = 1;
    for _step in 0..k {
        modulus *= p;
    }
    let mut a = 1;
    let mut b = 1;
    let mut n = 1;
    while a != 0 || b != 1 {
        let c = (a+b) % modulus;
        a = b;
        b = c;
        n += 1;
    }
    return n;
}

fn pisano(m: i64) -> i64 {
    let mut remainder = m;
    let mut multiple = 1;
    let mut prime = 2;
    while remainder > 1 {
        if prime*prime > remainder {
            prime = remainder;
        }
        let mut exponent = 0;
        while remainder % prime == 0 {
            exponent += 1;
            remainder = remainder / prime;
        }
        if exponent > 0 {
            let period = pisano_prime(prime,exponent);
            let mut u = multiple;
            let mut v = period;
            while v != 0 {
                let residue = u % v;
                u = v;
                v = residue;
            }
            multiple = multiple / u * period;
        }
        prime += 1;
    }
    return multiple;
}`,
};
