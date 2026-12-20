import { withSieve } from './odd-sieve.mjs';

// The independent reference in experiments/issue-57-session/prime-counts.mjs
// assigns each composite once using the smallest prime of its quotient.
export const primeSum = {
  pageid: 13970,
  revision: 420779,
  name: 'primeSum',
  inputs: [[0], [2], [3], [10], [11], [12], [2000000]],
  expected: [0, 0, 2, 17, 17, 28, 142913828922],
  ...withSieve({
    javascript: `function primeSum(limit) {
  let total = 0;
  if (limit > 2) {
    total = 2;
  }
  for (let i = 1; i < half; i++) {
    if (marked[i] === 0) {
      total += 2 * i + 1;
    }
  }
  return total;
}`,
    python: `def primeSum(limit):
    result = 0
    candidate = 3
    while candidate < limit:
        if marked[candidate // 2] == 0:
            result += candidate
        candidate += 2
    if limit > 2:
        result += 2
    return result`,
    rust: `fn primeSum(limit: i64) -> i64 {
    let mut sum = 0;
    if limit >= 3 {
        sum += 2;
    }
    let mut pos = half;
    while pos > 1 {
        pos -= 1;
        if marked[pos as usize] == 0 {
            sum += pos + pos + 1;
        }
    }
    return sum;
}`,
    go: `func primeSum(limit int) int {
    total := 0
    if limit > 2 {
        total += 2
    }
    odd := 3
    for index := 1; index < half; index++ {
        if marked[index] == 0 {
            total += odd
        }
        odd += 2
    }
    return total
}`,
  }),
};

export const radicals = {
  pageid: 18674,
  revision: 417571,
  name: 'radicals',
  inputs: [[1], [10], [1000000]],
  expected: [
    '1 / 1 0 0 0 0 0 0 0 / 0 0',
    '1 2 3 2 5 6 7 2 3 10 / 1 7 2 0 0 0 0 0 / 4 3',
    '1 2 3 2 5 6 7 2 3 10 11 6 13 14 15 2 17 6 19 10 21 22 23 6 5 26 3 14 29 30 31 2 33 34 35 6 37 38 39 10 41 42 43 22 15 46 47 6 7 10 33333 3937 111111 / 1 78734 288726 379720 208034 42492 2285 8 / 78498 236',
  ],
  javascript: `function radicals(limit) {
  const product = new Array(limit + 1).fill(0);
  const count = new Array(limit + 1).fill(0);
  const frequency = new Array(8).fill(0);
  let primes = 0;
  let powers = 0;
  let result = "";
  for (let n = 1; n < limit + 1; n++) {
    product[n] = 1;
  }
  for (let p = 2; p < limit + 1; p++) {
    if (product[p] === 1) {
      primes += 1;
      let power = p;
      while (power <= Math.floor(limit / p)) {
        powers += 1;
        power *= p;
      }
      let multiple = p;
      while (multiple <= limit) {
        product[multiple] *= p;
        count[multiple] += 1;
        multiple += p;
      }
    }
  }
  for (let i = 1; i < limit + 1; i++) {
    const k = count[i];
    frequency[k] += 1;
    if (i <= 50 || i === 99999 || i === 499999 || i === 999999) {
      const term = product[i];
      result = \`\${result}\${term} \`;
    }
  }
  result += "/";
  for (let j = 0; j < 8; j++) {
    const amount = frequency[j];
    result = \`\${result} \${amount}\`;
  }
  return \`\${result} / \${primes} \${powers}\`;
}`,
  python: `def radicals(bound):
    counts = [0] * (bound + 1)
    values = [0] * (bound + 1)
    totals = [0] * 8
    prime = 0
    higher = 0
    text = ""
    values[1] = 1
    for d in range(2, bound + 1):
        if counts[d] == 0:
            prime += 1
            q = bound // d
            while q >= d:
                higher += 1
                q = q // d
            pos = d
            while pos <= bound:
                if counts[pos] == 0:
                    values[pos] = 1
                counts[pos] += 1
                values[pos] *= d
                pos += d
    for n in range(1, bound + 1):
        slot = counts[n]
        totals[slot] += 1
        if n < 51 or n == 99999 or n == 499999 or n == 999999:
            value = values[n]
            text = f"{text}{value} "
    text += "/"
    for k in range(8):
        quantity = totals[k]
        text = f"{text} {quantity}"
    return f"{text} / {prime} {higher}"`,
  go: `func radicals(limit int) string {
    rad := make([]int, limit + 1)
    omega := make([]int, limit + 1)
    hist := make([]int, 8)
    primes := 0
    powers := 0
    out := ""
    rad[1] = 1
    n := 1
    for n <= limit {
        if rad[n] == 0 {
            primes++
            v := n
            for v <= limit / n {
                v *= n
                powers++
            }
            k := n
            for k <= limit {
                if rad[k] == 0 {
                    rad[k] = 1
                }
                rad[k] *= n
                omega[k]++
                k += n
            }
        }
        factors := omega[n]
        hist[factors]++
        if n <= 50 || n == 99999 || n == 499999 || n == 999999 {
            value := rad[n]
            out = fmt.Sprintf("%v%v ", out, value)
        }
        n++
    }
    out += "/"
    for i := 0; i < 8; i++ {
        entries := hist[i]
        out = fmt.Sprintf("%v %v", out, entries)
    }
    return fmt.Sprintf("%v / %v %v", out, primes, powers)
}`,
  rust: `fn radicals(end: i64) -> String {
    let mut products = vec![0; (end + 1) as usize];
    let mut degree = vec![0; (end + 1) as usize];
    let mut bins = vec![0; 8];
    let mut primes = 0;
    let mut powers = 0;
    let mut row = String::new();
    for x in 1..end + 1 {
        products[x as usize] = 1;
    }
    let mut prime = 2;
    while prime <= end {
        if degree[prime as usize] == 0 {
            primes += 1;
            let mut quotient = end / prime;
            while quotient >= prime {
                powers += 1;
                quotient = quotient / prime;
            }
            for factor in 1..end / prime + 1 {
                let idx = factor * prime;
                products[idx as usize] *= prime;
                degree[idx as usize] += 1;
            }
        }
        prime += 1;
    }
    for i in 1..end + 1 {
        let rank = degree[i as usize];
        bins[rank as usize] += 1;
        if i <= 50 || i == 99999 || i == 499999 || i == 999999 {
            let item = products[i as usize];
            row = format!("{}{} ", row, item);
        }
    }
    row.push_str("/");
    for b in 0..8 {
        let amount = bins[b as usize];
        row = format!("{} {}", row, amount);
    }
    return format!("{} / {} {}", row, primes, powers);
}`,
};
