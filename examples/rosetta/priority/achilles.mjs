// An Achilles number has no exponent one and the exponents have gcd one.
// Return its totient, or zero when either condition fails. The alternative
// construction from squares and cubes lives in sequence-reference.mjs.
export const achilles = {
  pageid: 14184,
  revision: 420293,
  name: ['powerphi', 'achilles'],
  inputs: [[1], [64], [72], [108], [360], [500], [784], [100000]],
  callees: [...Array(7).fill('powerphi'), 'achilles'],
  expected: [
    0,
    0,
    24,
    36,
    0,
    200,
    0,
    '72 108 200 288 392 432 500 648 675 800 864 968 972 1125 1152 1323 1352 1372 1568 1800 1944 2000 2312 2592 2700 2888 3087 3200 3267 3456 3528 3872 3888 4000 4232 4500 4563 4608 5000 5292 5324 5400 5408 5488 6075 6125 6272 6728 6912 7200 / 500 864 1944 2000 2592 3456 5000 10125 10368 12348 12500 16875 19652 19773 30375 31104 32000 33275 37044 40500 / 1 12 47 192',
  ],
  javascript: `function powerphi(n) {
  let remain = n;
  let phi = n;
  let common = 0;
  for (let d = 2; d * d <= remain; d++) {
    if (remain % d === 0) {
      phi -= Math.trunc(phi / d);
      let exponent = 0;
      while (remain % d === 0) {
        remain = Math.trunc(remain / d);
        exponent++;
      }
      if (exponent === 1) return 0;
      while (exponent > 0) {
        const r = common % exponent;
        common = exponent;
        exponent = r;
      }
    }
  }
  if (remain > 1 || common !== 1) return 0;
  return phi;
}

function achilles(limit) {
  let numbers = "";
  let strong = "";
  let hits = 0;
  let both = 0;
  let counts = "";
  let subtotal = 0;
  let boundary = 100;
  for (let n = 10; n < limit; n++) {
    const phi = powerphi(n);
    if (phi > 0) {
      subtotal++;
      if (hits < 50) {
        if (hits > 0) numbers += " ";
        numbers = \`\${numbers}\${n}\`;
        hits++;
      }
      if (both < 20 && powerphi(phi) > 0) {
        strong = \`\${strong} \${n}\`;
        both++;
      }
    }
    if (n + 1 === boundary) {
      counts = \`\${counts} \${subtotal}\`;
      subtotal = 0;
      boundary *= 10;
    }
  }
  return \`\${numbers} /\${strong} /\${counts}\`;
}`,
  python: `def powerphi(n):
    value = n
    totient = n
    divisor = 2
    gcd = 0
    while divisor * divisor <= value:
        if value % divisor == 0:
            value = value // divisor
            if value % divisor != 0:
                return 0
            totient = totient // divisor * (divisor - 1)
            power = 1
            while value % divisor == 0:
                value = value // divisor
                power += 1
            while gcd != 0:
                tmp = power % gcd
                power = gcd
                gcd = tmp
            gcd = power
        divisor += 1
    if value == 1 and gcd == 1:
        return totient
    return 0

def achilles(limit):
    first = ""
    others = ""
    counts = ""
    strong = 0
    total = 0
    start = 10
    while start < limit:
        before = total
        for num in range(start, start * 10):
            totient = powerphi(num)
            if totient != 0:
                total += 1
                if total <= 50:
                    if total != 1:
                        first += " "
                    first = f"{first}{num}"
                if powerphi(totient) != 0:
                    strong += 1
                    if strong <= 20:
                        others = f"{others} {num}"
        size = total - before
        counts = f"{counts} {size}"
        start *= 10
    return f"{first} /{others} /{counts}"`,
  go: `func powerphi(n int) int {
    phi := 1
    degree := 0
    left := n
    d := 2
    for d * d <= left {
        if left % d == 0 {
            exponent := 0
            part := 1
            for left % d == 0 {
                part *= d
                exponent++
                left = left / d
            }
            if exponent < 2 {
                return 0
            }
            phi *= part - part / d
            for exponent > 0 {
                next := degree % exponent
                degree = exponent
                exponent = next
            }
        }
        d++
    }
    if degree != 1 || left != 1 {
        return 0
    }
    return phi
}

func achilles(limit int) string {
    out := ""
    extra := ""
    stats := ""
    found := 0
    strong := 0
    for low := 10; low < limit; low *= 10 {
        count := 0
        for candidate := low; candidate < 10 * low; candidate++ {
            value := powerphi(candidate)
            if value != 0 {
                count++
                if found < 50 {
                    if found != 0 {
                        out += " "
                    }
                    out = fmt.Sprintf("%v%v", out, candidate)
                    found++
                }
                if strong < 20 && powerphi(value) != 0 {
                    extra = fmt.Sprintf("%v %v", extra, candidate)
                    strong++
                }
            }
        }
        stats = fmt.Sprintf("%v %v", stats, count)
    }
    return fmt.Sprintf("%v /%v /%v", out, extra, stats)
}`,
  rust: `fn powerphi(n: i64) -> i64 {
    let mut phi = n;
    let mut x = n;
    let mut common = 0;
    let mut d = 2;
    while d * d <= x {
        if x % d == 0 {
            if x % (d * d) != 0 {
                return 0;
            }
            phi -= phi / d;
            x = x / (d * d);
            let mut k = 2;
            while x % d == 0 {
                k += 1;
                x = x / d;
            }
            while k != 0 {
                let remainder = common % k;
                common = k;
                k = remainder;
            }
        }
        d += 1;
    }
    if common == 1 && x == 1 {
        return phi;
    }
    0
}

fn achilles(limit: i64) -> String {
    let mut list = String::new();
    let mut strong = String::new();
    let mut totals = String::new();
    let mut count = 0;
    let mut matches = 0;
    let mut digitcount = 0;
    let mut next = 100;
    for n in 10..limit {
        let value = powerphi(n);
        if value > 0 {
            count += 1;
            digitcount += 1;
            if count <= 50 {
                if count > 1 {
                    list.push_str(" ");
                }
                list = format!("{}{}", list, n);
            }
            if matches < 20 && powerphi(value) > 0 {
                strong = format!("{} {}", strong, n);
                matches += 1;
            }
        }
        if n == next - 1 {
            totals = format!("{} {}", totals, digitcount);
            digitcount = 0;
            next *= 10;
        }
    }
    format!("{} /{} /{}", list, strong, totals)
}`,
};
