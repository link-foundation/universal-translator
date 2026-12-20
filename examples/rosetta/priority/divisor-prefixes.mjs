// An even n has largest proper divisor n/2. Every eligible prefix
// excludes that divisor (otherwise n is perfect). Sum all divisors
// by splitting off the power of two, then remove the suffix n, n/2,
// n/3, ... over divisors of n. Count all pairs only for actual hits.
// The independent increasing-order sieve also checks odd candidates:
// node experiments/issue-57-session/divisor-prefixes.mjs
export const divisorPrefixes = {
  pageid: 14386,
  revision: 417274,
  name: 'prefixes',
  inputs: [[48], [2100], [1600000]],
  expected: [
    '24 6',
    '24 6\n2016 31',
    '24 6\n2016 31\n8190 43\n42336 66\n45864 66\n392448 68\n714240 113\n1571328 115',
  ],
  javascript: `function prefixes(limit) {
  const size = Math.trunc(limit / 4) + 1;
  const odd = new Array(size).fill(0);
  for (let d = 1; d < size; d += 2) {
    for (let j = Math.trunc(3 * d / 2); j < size; j += d) {
      odd[j] += d;
    }
  }
  let out = "";
  for (let n = 2; n <= limit; n += 2) {
    let m = Math.trunc(n / 2);
    let factor = 3;
    while (m % 2 === 0) {
      m = Math.trunc(m / 2);
      factor = 2 * factor + 1;
    }
    let rest = (odd[Math.trunc(m / 2)] + m) * factor - 2 * n - Math.trunc(n / 2);
    let removed = 2;
    let q = 3;
    while (rest > 0) {
      if (n % q === 0) {
        rest -= Math.trunc(n / q);
        removed++;
      }
      q++;
    }
    if (rest === 0) {
      let count = 0;
      let a = 1;
      while (a * a <= n) {
        if (n % a === 0) {
          count += 2;
          if (a * a === n) count--;
        }
        a++;
      }
      const k = count - removed;
      if (out !== "") out += "\\n";
      out = \`\${out}\${n} \${k}\`;
    }
  }
  return out;
}`,
  python: `def prefixes(limit):
    bound = limit // 2
    size = bound // 2 + 1
    sigma = [0] * size
    for i in range(size):
        sigma[i] = i * 2 + 1
    for d in range(1, bound // 3 + 1, 2):
        for j in range((3 * d) // 2, size, d):
            sigma[j] += d
    text = ""
    for half in range(1, bound + 1):
        m = half
        power = 4
        while m % 2 == 0:
            power = power * 2
            m = m // 2
        n = half * 2
        total = sigma[m // 2] * (power - 1) - 3 * half
        d = 3
        omitted = 2
        while total > n:
            if n % d == 0:
                total -= n // d
                omitted += 1
            d += 1
        if total == n:
            k = 0 - omitted
            a = 1
            while a * a < n:
                if n % a == 0:
                    k += 2
                a += 1
            if a * a == n:
                k += 1
            if text != "":
                text += "\\n"
            text = f"{text}{n} {k}"
    return text`,
  go: `func prefixes(limit int) string {
    size := limit / 4 + 1
    proper := make([]int, size)
    for i := 1; i < size; i++ {
        proper[i] = 1
    }
    for d := 3; 3 * d <= limit / 2; d += 2 {
        j := 3 * d / 2
        for j < size {
            proper[j] += d
            j += d
        }
    }
    answer := ""
    for n := 2; n <= limit; n += 2 {
        odd := n
        mult := 1
        for odd % 2 == 0 {
            mult = mult * 2 + 1
            odd = odd / 2
        }
        sum := mult * (proper[odd / 2] + odd) - n - n / 2
        skip := 2
        denom := 3
        for sum > n {
            if n % denom == 0 {
                sum -= n / denom
                skip++
            }
            denom++
        }
        if sum == n {
            count := 0
            for b := 1; b * b <= n; b++ {
                if n % b == 0 {
                    count++
                    if b * b < n {
                        count++
                    }
                }
            }
            k := count - skip
            if answer != "" {
                answer += "\\n"
            }
            answer = fmt.Sprintf("%v%v %v", answer, n, k)
        }
    }
    return answer
}`,
  rust: `fn prefixes(limit: i64) -> String {
    let size = limit / 4 + 1;
    let mut totals = vec![0; size as usize];
    let mut odd = 1;
    while odd <= limit / 2 {
        let mut multiple = odd;
        while multiple <= limit / 2 {
            totals[(multiple / 2) as usize] += odd;
            multiple += 2 * odd;
        }
        odd += 2;
    }
    let mut out = String::new();
    for half in 1..(limit / 2 + 1) {
        let mut m = half;
        let mut scale = 4;
        while m % 2 == 0 {
            scale = scale * 2;
            m = m / 2;
        }
        let n = 2 * half;
        let mut extra = totals[(m / 2) as usize] * (scale - 1) - 5 * half;
        let mut cut = 2;
        let mut p = 3;
        while extra > 0 {
            if n % p == 0 {
                extra -= n / p;
                cut += 1;
            }
            p += 1;
        }
        if extra == 0 {
            let mut k = 0;
            let mut d = 1;
            while d * d <= n {
                if n % d == 0 {
                    if d * d == n {
                        k += 1;
                    } else {
                        k += 2;
                    }
                }
                d += 1;
            }
            k -= cut;
            if out != "" {
                out.push_str("\\n");
            }
            out = format!("{}{} {}", out, n, k);
        }
    }
    out
}`,
};
