import { withSieve } from './odd-sieve.mjs';
import { happyTable } from './square-chains.mjs';

// For a k-digit number, the first sum is in [1, 81*k]. Reuse the
// precomputed endpoints from page 10310. Test the fractions exactly.
export const happyPrimes = {
  pageid: 21351,
  revision: 420835,
  name: 'ratios',
  inputs: [
    [8, 1],
    [10, 1],
    [11, 2],
    [510000, 6],
  ],
  expected: [
    '7 / 2 2 7',
    '7 / 2 2 7',
    '7 / 2 2 7 3 3 10',
    '7 13 19 23 31 79 97 103 109 139 167 193 239 263 293 313 331 367 379 383 397 409 487 563 617 653 673 683 709 739 761 863 881 907 937 1009 1033 1039 1093 1151 1277 1303 1373 1427 1447 1481 1487 1511 1607 1663 / 2 2 7 3 3 10 4 140 973 5 260 1760 6 396 2620 7 1253 8571 8 2960 19398 9 6984 45385 10 18140 123669 11 34848 235265 12 72816 500245',
  ],
  ...withSieve({
    javascript: `function ratios(limit, width) {
${happyTable.javascript}
  let count = 0;
  let primes = 0;
  let denominator = 2;
  let records = "";
  let values = "";
  for (let x = 1; x < limit; x++) {
    let v = x;
    let sum = 0;
    while (v > 0) {
      const d = v % 10;
      sum += d * d;
      v = Math.trunc(v / 10);
    }
    if (happy[sum] === 1) {
      count++;
      if (x % 2 === 1 && marked[Math.trunc(x / 2)] === 0) {
        primes++;
        if (primes <= 50) {
          if (primes > 1) values += " ";
          values = \`\${values}\${x}\`;
        }
      }
      if (primes > 0 && denominator * primes <= count) {
        records = \`\${records} \${denominator} \${count} \${x}\`;
        denominator++;
      }
    }
  }
  return \`\${values} /\${records}\`;
}`,
    python: `def ratios(limit, width):
${happyTable.python}
    hits = 0
    values = ""
    records = ""
    total = 0
    goal = 2
    for candidate in range(1, limit):
        x = candidate
        score = 0
        while x > 0:
            last = x % 10
            score += last * last
            x = x // 10
        if happy[score] == 1:
            total += 1
            if candidate % 2 == 1 and marked[candidate // 2] == 0:
                if hits < 50:
                    if hits != 0:
                        values += " "
                    values = f"{values}{candidate}"
                hits += 1
            if total >= 2 and total >= goal * hits:
                records = f"{records} {goal} {total} {candidate}"
                goal += 1
    return f"{values} /{records}"`,
    go: `func ratios(limit int, width int) string {
${happyTable.go}
    values := ""
    records := ""
    goal := 2
    total := 0
    hits := 0
    next := 1
    for next < limit {
        x := next
        sum := 0
        for x > 0 {
            d := x % 10
            x = x / 10
            sum += d * d
        }
        if happy[sum] != 0 {
            total++
            if next % 2 != 0 && marked[next / 2] == 0 {
                hits++
                if hits <= 50 {
                    if hits > 1 {
                        values += " "
                    }
                    values = fmt.Sprintf("%v%v", values, next)
                }
            }
            if hits != 0 && hits * goal <= total {
                records = fmt.Sprintf("%v %v %v %v", records, goal, total, next)
                goal++
            }
        }
        next++
    }
    return fmt.Sprintf("%v /%v", values, records)
}`,
    rust: `fn ratios(limit: i64, width: i64) -> String {
${happyTable.rust}
    let mut population = 0;
    let mut primes = 0;
    let mut target = 2;
    let mut list = String::new();
    let mut report = String::new();
    for x in 1..limit {
        let mut v = x;
        let mut total = 0;
        while v != 0 {
            let digit = v % 10;
            total += digit * digit;
            v = v / 10;
        }
        if happy[total as usize] == 1 {
            population += 1;
            if x % 2 == 1 && marked[(x / 2) as usize] == 0 {
                primes += 1;
                if primes <= 50 {
                    if primes > 1 {
                        list.push_str(" ");
                    }
                    list = format!("{}{}", list, x);
                }
            }
            if population > 1 && population >= primes * target {
                report = format!("{} {} {} {}", report, target, population, x);
                target += 1;
            }
        }
    }
    format!("{} /{}", list, report)
}`,
  }),
};
