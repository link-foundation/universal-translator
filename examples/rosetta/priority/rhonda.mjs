// The independent prime-power sieve in experiments/issue-57-session/
// rhonda-numbers.mjs verifies every non-prime base from 2 through 36.
// The last tenth term is 244713 in base 4. Bound the searches even
// when called with a prime base, which has no solutions.
export const rhonda = {
  pageid: 14139,
  revision: 417589,
  name: 'rhonda',
  inputs: [
    [4],
    [6],
    [8],
    [9],
    [10],
    [12],
    [14],
    [15],
    [16],
    [18],
    [20],
    [21],
    [22],
    [24],
    [25],
    [26],
    [27],
    [28],
    [30],
    [32],
    [33],
    [34],
    [35],
    [36],
  ],
  expected: [
    '4 10206 11935 12150 16031 45030 94185 113022 114415 191149 244713',
    '6 855 1029 3813 5577 7040 7304 15104 19136 35350 36992',
    '8 1836 6318 6622 10530 14500 14739 17655 18550 25398 25956',
    '9 15540 21054 25331 44360 44660 44733 47652 50560 54944 76857',
    '10 1568 2835 4752 5265 5439 5664 5824 5832 8526 12985',
    '12 560 800 3993 4425 4602 4888 7315 8296 9315 11849',
    '14 11475 18655 20565 29631 31725 45387 58404 58667 59950 63945',
    '15 2392 2472 11468 15873 17424 18126 19152 20079 24388 30758',
    '16 1000 1134 6776 15912 19624 20043 20355 23946 26296 29070',
    '18 1470 3000 8918 17025 19402 20650 21120 22156 26522 36549',
    '20 1815 11050 15295 21165 22165 30702 34510 34645 42292 44165',
    '21 1632 5390 8512 12992 15678 25038 29412 34017 39552 48895',
    '22 2695 4128 7865 28800 31710 37030 71875 74306 117760 117895',
    '24 2080 2709 3976 5628 5656 7144 8296 9030 10094 17612',
    '25 6764 9633 13260 22022 53382 57640 66015 69006 97014 140130',
    '26 7788 9322 9374 11160 22165 27885 34905 44785 47385 49257',
    '27 4797 11844 12078 13200 14841 17750 24320 26883 27477 46455',
    '28 3094 5808 5832 7462 11160 13671 27270 28194 28638 39375',
    '30 3024 3168 5115 5346 5950 6762 7750 7956 8470 9476',
    '32 1944 3600 13520 15876 16732 16849 25410 25752 28951 47472',
    '33 756 7040 7568 13826 24930 30613 59345 63555 64372 131427',
    '34 5661 14161 15620 16473 22185 37145 125579 134692 135405 138472',
    '35 8232 9476 9633 18634 30954 41905 52215 52440 56889 61992',
    '36 1000 4800 5670 8190 10998 12412 13300 15750 16821 23016',
  ],
  javascript: `function rhonda(base) {
  let line = \`\${base}\`;
  let found = 0;
  let n = base;
  while (found < 10 && n <= 250000) {
    let digits = n;
    let product = 1;
    while (digits > 0 && product > 0) {
      product *= digits % base;
      digits = Math.trunc(digits / base);
    }
    if (product > 0 && product % base === 0) {
      let target = Math.trunc(product / base);
      let value = n;
      let p = 2;
      while (p * p <= value && target > 0) {
        while (value % p === 0) {
          value = Math.trunc(value / p);
          target -= p;
        }
        p++;
      }
      if (value > 1) target -= value;
      if (target === 0) {
        line = \`\${line} \${n}\`;
        found++;
      }
    }
    n++;
  }
  return line;
}`,
  python: `def rhonda(base):
    result = f"{base}"
    count = 0
    candidate = base
    while candidate <= 250000 and count < 10:
        value = candidate
        digits = 1
        while digits > 0 and value > 0:
            digits *= value % base
            value = value // base
        if digits >= base and digits % base == 0:
            rest = candidate
            divisor = 2
            total = 0
            while divisor * divisor <= rest:
                if rest % divisor == 0:
                    total += divisor
                    rest = rest // divisor
                else:
                    divisor += 1
            if rest > 1:
                total += rest
            if total * base == digits:
                count += 1
                result = f"{result} {candidate}"
        candidate += 1
    return result`,
  go: `func rhonda(base int) string {
    row := fmt.Sprintf("%v", base)
    n := base
    need := 10
    for need > 0 && n <= 250000 {
        mul := 1
        part := n
        for part != 0 && mul != 0 {
            mul *= part % base
            part = part / base
        }
        if mul > 0 && mul % base == 0 {
            sum := 0
            q := n
            for q % 2 == 0 {
                sum += 2
                q = q / 2
            }
            for d := 3; d * d <= q; d += 2 {
                for q % d == 0 {
                    sum += d
                    q = q / d
                }
            }
            if q > 1 {
                sum += q
            }
            if mul == base * sum {
                row = fmt.Sprintf("%v %v", row, n)
                need--
            }
        }
        n++
    }
    return row
}`,
  rust: `fn rhonda(base: i64) -> String {
    let mut text = format!("{}", base);
    let mut number = base;
    let mut count = 0;
    while number <= 250000 && count < 10 {
        let mut product = number % base;
        let mut quotient = number / base;
        while quotient != 0 && product != 0 {
            product *= quotient % base;
            quotient = quotient / base;
        }
        if product != 0 && product % base == 0 {
            let mut residual = number;
            let mut p = 2;
            let mut sum = 0;
            while p * p <= residual {
                while residual % p == 0 {
                    sum += p;
                    residual = residual / p;
                }
                p += 1;
            }
            if residual != 1 {
                sum += residual;
            }
            if sum == product / base {
                count += 1;
                text = format!("{} {}", text, number);
            }
        }
        number += 1;
    }
    return text;
}`,
};
