import { table, withSieve } from './odd-sieve.mjs';

// Enumerate the smaller prime first in a separate linear sieve, including
// the only representation that uses 2. A repeated prime counts once.
function reference(limit, stop) {
  const { primes, isPrime } = table(limit);
  function count(even) {
    let ways = 0;
    for (const prime of primes) {
      if (prime * 2 > even) {
        break;
      }
      if (isPrime(even - prime)) {
        ways++;
      }
    }
    return ways;
  }
  const counts = [];
  for (let n = 4; n <= stop; n += 2) {
    counts.push(count(n));
  }
  counts.push(count(limit));
  return counts.join(' ');
}

export const goldbach = {
  pageid: 14253,
  revision: 416606,
  name: 'comet',
  inputs: [[1000000, 2000]],
  expected: [reference(1000000, 2000)],
  ...withSieve({
    javascript: `function comet(limit, stop) {
  let out = "1";
  let even = 6;
  while (even <= limit) {
    let ways = 0;
    for (let a = 3; a * 2 <= even; a += 2) {
      if (marked[Math.floor(a / 2)] === 0 && marked[Math.floor((even - a) / 2)] === 0) {
        ways++;
      }
    }
    out = \`\${out} \${ways}\`;
    even += 2;
    if (even > stop && even < limit) {
      even = limit;
    }
  }
  return out;
}`,
    python: `def comet(limit, stop):
    result = "1"
    for row in range(2, stop // 2 + 1):
        halfsum = row + 1
        if row == stop // 2:
            halfsum = limit // 2
        count = 0
        left = 1
        right = halfsum - 2
        while left <= right:
            if marked[left] + marked[right] == 0:
                count += 1
            left += 1
            right -= 1
        result = f"{result} {count}"
    return result`,
    go: `func comet(limit int, stop int) string {
  out := "1"
  for n := 6; n <= stop + 2; n += 2 {
    target := n
    if n > stop {
      target = limit
    }
    pairs := 0
    for q := target - 3; q * 2 >= target; q -= 2 {
      if marked[q / 2] == 0 && marked[(target - q) / 2] == 0 {
        pairs += 1
      }
    }
    out = fmt.Sprintf("%v %v", out, pairs)
  }
  return out
}`,
    rust: `fn comet(limit: i64, stop: i64) -> String {
  let mut result = String::from("1");
  let mut mid = 3;
  while mid <= half {
    let mut ways = 0;
    let mut odd = mid;
    if odd % 2 == 0 {
      odd -= 1;
    }
    while odd >= 3 {
      let other = mid * 2 - odd;
      if marked[(odd / 2) as usize] == 0 && marked[(other / 2) as usize] == 0 {
        ways += 1;
      }
      odd -= 2;
    }
    result = format!("{} {}", result, ways);
    mid += 1;
    if mid * 2 > stop && mid < half {
      mid = half;
    }
  }
  return result;
}`,
  }),
};
