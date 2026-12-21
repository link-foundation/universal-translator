// Fixed pairs make the test independent of the four divisor sum algorithms.
// Include a perfect number, a pair cut off at the upper bound and the full range.
const pairs = [
  [220, 284],
  [1184, 1210],
  [2620, 2924],
  [5020, 5564],
  [6232, 6368],
  [10744, 10856],
  [12285, 14595],
  [17296, 18416],
];
const limits = [7, 284, 285, 20000];

export const amicable = {
  pageid: 10463,
  revision: 419025,
  name: 'amicable',
  inputs: limits.map((n) => [n]),
  expected: limits.map((limit) =>
    pairs
      .filter(([, b]) => b < limit)
      .map(([a, b]) => `(${a},${b})`)
      .join('')
  ),
  javascript: `function amicable(limit) {
  const sums = new Array(limit).fill(0);
  for (let divisor = 1; divisor < limit; divisor++) {
    let multiple = divisor + divisor;
    while (multiple < limit) {
      sums[multiple] += divisor;
      multiple += divisor;
    }
  }
  let pairs = "";
  for (let a = 2; a < limit; a++) {
    const b = sums[a];
    if (a < b && b < limit && sums[b] === a) {
      pairs = \`\${pairs}(\${a},\${b})\`;
    }
  }
  return pairs;
}`,
  python: `def amicable(bound):
    totals = [0] * bound
    for n in range(2, bound):
        divisor = 1
        while divisor * divisor <= n:
            if n % divisor == 0:
                totals[n] += divisor
                partner = n // divisor
                if divisor > 1 and partner != divisor:
                    totals[n] += partner
            divisor += 1
    result = ""
    for low in range(2, bound):
        high = totals[low]
        if low < high and high < bound and totals[high] == low:
            result = f"{result}({low},{high})"
    return result`,
  go: `func amicable(end int) string {
    divisors := make([]int, end)
    d := end / 2
    for d > 0 {
        n := 2 * d
        for n < end {
            divisors[n] += d
            n += d
        }
        d--
    }
    result := ""
    for first := 2; first < end; first++ {
        other := divisors[first]
        if other > first && other < end && divisors[other] == first {
            result = fmt.Sprintf("%v(%v,%v)", result, first, other)
        }
    }
    return result
}`,
  rust: `fn amicable(bound: i64) -> String {
    let mut sums = vec![0; bound as usize];
    let mut output = String::new();
    for small in 1..bound {
        let mut factor = 2;
        while factor * small < bound {
            sums[(factor * small) as usize] += small;
            factor += 1;
        }
    }
    let mut index: i64 = 2;
    while index < bound {
        let mate = sums[index as usize];
        if mate > index && mate < bound && sums[mate as usize] == index {
            output = format!("{}({},{})", output, index, mate);
        }
        index += 1;
    }
    return output;
}`,
};
