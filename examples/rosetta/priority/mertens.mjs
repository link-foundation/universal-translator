import { display } from './matrix-output.mjs';

// M = gamma + sum_{n>=2} mu(n) log(zeta(n))/n. For the oracle,
// factor n and sum zeta directly, with an Euler-Maclaurin tail at 128.
// The programs instead sieve mu and Euler-transform alternating eta.
function mobius(n) {
  let sign = 1;
  for (let p = 2; p <= n; p++) {
    if (n % p === 0) {
      if (n % (p * p) === 0) {
        return 0;
      }
      sign *= -1;
      n /= p;
    }
  }
  return sign;
}

function reference(limit) {
  let result = 0.5772156649015329;
  for (let s = 2; s <= limit; s++) {
    const n = 128;
    const tail =
      n / (s - 1) +
      0.5 +
      s / (12 * n) -
      (s * (s + 1) * (s + 2)) / (720 * n ** 3) +
      (s * (s + 1) * (s + 2) * (s + 3) * (s + 4)) / (30240 * n ** 5);
    let zeta = tail / n ** s;
    for (let k = n - 1; k > 0; k--) {
      zeta += k ** -s;
    }
    result += (mobius(s) * Math.log(zeta)) / s;
  }
  return result.toFixed(12);
}

const limits = [48, 2, 6, 12];
const precise = (code) => code.replaceAll('100000.0', '1000000000000.0');

export const mertens = {
  pageid: 18212,
  revision: 417454,
  name: 'mertens',
  inputs: limits.map((n) => [n]),
  expected: limits.map(reference),
  javascript: `${precise(display.javascript)}

function mertens(limit) {
    const mu = new Array(limit+1).fill(0.0);
    mu[1] = 1.0;
    for (let d = 1; d <= limit; d++) {
        for (let k = d+d; k <= limit; k += d) {
            mu[k] -= mu[d];
        }
    }
    const row = new Array(56).fill(0.0);
    let result = 0.5772156649015329;
    let exponent = 1.0;
    let halfPower = 1.0;
    for (let s = 2; s <= limit; s++) {
        exponent += 1.0;
        halfPower *= 0.5;
        if (mu[s] !== 0.0) {
            let base = 1.0;
            for (let i = 0; i < 56; i++) {
                let v = 1.0;
                for (let j = 0; j < s; j++) v = v / base;
                row[i] = v;
                base += 1.0;
            }
            let eta = 0.0;
            let scale = 0.5;
            let length = 56;
            while (length > 0) {
                eta += scale*row[0];
                scale *= 0.5;
                length--;
                for (let a = 0; a < length; a++) row[a] -= row[a+1];
            }
            const zeta = eta/(1.0-halfPower);
            const t = (zeta-1.0)/(zeta+1.0);
            let log = 0.0;
            let odd = 1.0;
            let power = t;
            for (let b = 0; b < 20; b++) {
                log += 2.0*power/odd;
                power *= t*t;
                odd += 2.0;
            }
            result += mu[s]*log/exponent;
        }
    }
    return display([result], 1);
}`,
  python: `${precise(display.python)}

def mertens(limit):
    mu = [0.0] * (limit + 1)
    mu[1] = 1.0
    for d in range(1, limit + 1):
        m = 2*d
        while m <= limit:
            mu[m] -= mu[d]
            m += d
    series = [0.0] * 56
    total = 0.5772156649015329
    order = 1.0
    factor = 1.0
    for n in range(2, limit + 1):
        order += 1.0
        factor *= 0.5
        if mu[n] != 0.0:
            den = 0.0
            for index in range(56):
                den += 1.0
                inverse = 1.0/den
                term = inverse
                for repetition in range(1,n):
                    term *= inverse
                series[index] = term
            eta = 0.0
            weight = 1.0
            for level in range(56):
                weight *= 0.5
                eta += series[0]*weight
                for pos in range(55-level):
                    series[pos] = series[pos] - series[pos+1]
            z = eta/(1.0-factor)
            x = (z-1.0)/(z+1.0)
            value = 0.0
            odd = 39.0
            while odd > 0.0:
                value = 1.0/odd + x*x*value
                odd -= 2.0
            total += 2.0*x*value*mu[n]/order
    return display([total], 1)`,
  go: `${precise(display.go)}

func mertens(limit int) string {
    mu := make([]float64, limit+1)
    mu[1] = 1.0
    for divisor := 1; divisor <= limit; divisor++ {
        for j := 2*divisor; j <= limit; j += divisor {
            mu[j] -= mu[divisor]
        }
    }
    work := make([]float64, 56)
    total := 0.5772156649015329
    order := 1.0
    scale := 1.0
    for n := 2; n <= limit; n++ {
        order += 1.0
        scale *= 0.5
        if mu[n] != 0.0 {
            base := 1.0
            for i := 0; i < 56; i++ {
                power := 1.0
                for count := 0; count < n; count++ {
                    power *= base
                }
                work[i] = 1.0/power
                base += 1.0
            }
            eta := 0.0
            weight := 0.5
            for level := 0; level < 56; level++ {
                eta += weight*work[0]
                weight *= 0.5
                for p := 0; p < 55-level; p++ {
                    work[p] = work[p]-work[p+1]
                }
            }
            argument := (eta-(1.0-scale))/(eta+(1.0-scale))
            series := 0.0
            term := argument
            den := 1.0
            for den < 40.0 {
                series += term/den
                term *= argument*argument
                den += 2.0
            }
            total += 2.0*series*mu[n]/order
        }
    }
    return display([]float64{total},1)
}`,
  rust: `${precise(display.rust)}

fn mertens(limit: i64) -> String {
    let mut mu = vec![0.0; (limit + 1) as usize];
    mu[1] = 1.0;
    for d in 1..limit+1 {
        let mut multiple = d+d;
        while multiple <= limit {
            let entry = mu[d as usize];
            mu[multiple as usize] -= entry;
            multiple += d;
        }
    }
    let mut table = vec![0.0; 56];
    let mut estimate = 0.5772156649015329;
    let mut exponent = 1.0;
    let mut dyadic = 1.0;
    for s in 2..limit+1 {
        exponent += 1.0;
        dyadic *= 0.5;
        if mu[s as usize] != 0.0 {
            let mut k = 1.0;
            for i in 0..56 {
                let mut value = 1.0;
                for rep in 0..s {
                    value = value/k;
                }
                table[i as usize] = value;
                k += 1.0;
            }
            let mut eta = 0.0;
            let mut weight = 0.5;
            let mut width = 56;
            while width > 0 {
                eta += table[0]*weight;
                weight *= 0.5;
                width -= 1;
                for col in 0..width {
                    let adjacent = table[(col+1) as usize];
                    table[col as usize] -= adjacent;
                }
            }
            let z = eta/(1.0-dyadic);
            let ratio = (z-1.0)/(z+1.0);
            let mut poly = 0.0;
            let mut index = 39.0;
            while index >= 1.0 {
                poly = poly*ratio*ratio + 2.0/index;
                index -= 2.0;
            }
            estimate += mu[s as usize]*ratio*poly/exponent;
        }
    }
    return display(vec![estimate], 1);
}`,
};
