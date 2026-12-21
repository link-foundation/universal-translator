// Classify strings "2" through "1000", excluding 1. For the finite
// search through the decimal value, verify that each survivor really
// is composite in *every* valid base. A zero constant (except "10"),
// common digit divisor or fixed parity can force compositeness.
// For quadratics a square discriminant gives two integer linear
// factors with positive leading coefficients and nonnegative constant
// terms. Each factor is thus at least the base. The only four-digit
// input, "1000", is always the cube of the base.
function composite(n) {
  if (n < 10) {
    return [4, 6, 8, 9].includes(n);
  }
  if (n % 10 === 0) {
    return n !== 10;
  }
  const [a, b, c] = [...String(n).padStart(3, '0')].map(Number);
  return (
    [2, 3, 5, 7].some((p) => !(a % p || b % p || c % p)) ||
    (c % 2 === 0 && (a + b) % 2 === 0) ||
    (a > 0 && Number.isInteger(Math.sqrt(b * b - 4 * a * c)))
  );
}
function expected([limit, count, odds]) {
  const values = Array.from({ length: limit - 1 }, (_, i) => i + 2).filter(
    composite
  );
  const odd = values.filter((n) => n % 2);
  const percent = (n) => `${((100 * n) / values.length).toFixed(2)}%`;
  return [
    values.slice(0, count).join(' '),
    odd.slice(0, odds).join(' '),
    [
      values.length,
      percent(odd.length),
      percent(values.length - odd.length),
    ].join(' '),
  ].join('\n');
}
const inputs = [
  [100, 10, 2],
  [1000, 40, 20],
];
const pan = {
  pageid: 14383,
  revision: 417514,
  inputs,
  expected: inputs.map(expected),
  name: `nonprimes`,
  javascript: `function nonprimes(limit, count, odds) {
  let out = "";
  let total = 0;
  let oddCount = 0;
  const found = new Array(limit + 1).fill(0);
  for (let n = 2; n < limit + 1; n++) {
    let high = 0;
    let place = 1;
    let rest = n;
    while (rest > 0) {
      if (rest % 10 > high) {
        high = rest % 10;
      }
      rest = Math.floor(rest / 10);
      if (rest > 0) {
        place = place * 10;
      }
    }
    let base = high + 1;
    let upper = n;
    if (upper < 10) {
      upper = 10;
    }
    if (n > 10 && n % 10 === 0) {
      upper = 0;
    }
    let accepted = 1;
    while (base <= upper && accepted === 1) {
      let value = 0;
      let step = place;
      while (step > 0) {
        value = value * base + Math.floor(n / step) % 10;
        step = Math.floor(step / 10);
      }
      let divisor = 2;
      while (divisor * divisor <= value && value % divisor !== 0) {
        divisor += 1;
      }
      if (divisor * divisor > value) {
        accepted = 0;
      }
      base += 1;
    }
    if (accepted === 1) {
      found[total] = n;
      total += 1;
      oddCount += n % 2;
    }
  }
  for (let mode = 0; mode < 2; mode++) {
    let needed = count;
    if (mode === 1) {
      needed = odds;
    }
    let shown = 0;
    for (let j = 0; j < total; j++) {
      const term = found[j];
      if (shown < needed && term % 2 >= mode) {
        if (shown > 0) {
          out += " ";
        }
        out = \`\${out}\${term}\`;
        shown += 1;
      }
    }
    out += "\\n";
  }
  out = \`\${out}\${total}\`;
  for (let part = 0; part < 2; part++) {
    let amount = oddCount;
    if (part === 1) {
      amount = total - oddCount;
    }
    const twice = amount * 20000 + total;
    const rounded = Math.floor(twice / (2 * total));
    const whole = Math.floor(rounded / 100);
    const tenths = Math.floor(rounded / 10) % 10;
    const units = rounded % 10;
    out += " ";
    out = \`\${out}\${whole}\`;
    out += ".";
    out = \`\${out}\${tenths}\${units}\`;
    out += "%";
  }
  return out;
}`,
  python: `def nonprimes(limit, count, odds):
    out = ""
    total = 0
    oddCount = 0
    found = [0] * (limit + 1)
    for n in range(2, limit + 1):
        high = 0
        place = 1
        rest = n
        while rest > 0:
            if rest % 10 > high:
                high = rest % 10
            rest = rest // 10
            if rest > 0:
                place = place * 10
        base = high + 1
        upper = n
        if upper < 10:
            upper = 10
        if n > 10 and n % 10 == 0:
            upper = 0
        accepted = 1
        while base <= upper and accepted == 1:
            value = 0
            step = place
            while step > 0:
                value = value * base + n // step % 10
                step = step // 10
            divisor = 2
            while divisor * divisor <= value and value % divisor != 0:
                divisor += 1
            if divisor * divisor > value:
                accepted = 0
            base += 1
        if accepted == 1:
            found[total] = n
            total += 1
            oddCount += n % 2
    for mode in range(0, 2):
        needed = count
        if mode == 1:
            needed = odds
        shown = 0
        for j in range(0, total):
            term = found[j]
            if shown < needed and term % 2 >= mode:
                if shown > 0:
                    out += " "
                out = f"{out}{term}"
                shown += 1
        out += "\\n"
    out = f"{out}{total}"
    for part in range(0, 2):
        amount = oddCount
        if part == 1:
            amount = total - oddCount
        twice = amount * 20000 + total
        rounded = twice // (2 * total)
        whole = rounded // 100
        tenths = rounded // 10 % 10
        units = rounded % 10
        out += " "
        out = f"{out}{whole}"
        out += "."
        out = f"{out}{tenths}{units}"
        out += "%"
    return out`,
  go: `func nonprimes(limit int, count int, odds int) string {
  out := ""
  total := 0
  oddCount := 0
  found := make([]int, limit + 1)
  for n := 2; n < limit + 1; n++ {
    high := 0
    place := 1
    rest := n
    for rest > 0 {
      if rest % 10 > high {
        high = rest % 10
      }
      rest = rest / 10
      if rest > 0 {
        place = place * 10
      }
    }
    base := high + 1
    upper := n
    if upper < 10 {
      upper = 10
    }
    if n > 10 && n % 10 == 0 {
      upper = 0
    }
    accepted := 1
    for base <= upper && accepted == 1 {
      value := 0
      step := place
      for step > 0 {
        value = value * base + n / step % 10
        step = step / 10
      }
      divisor := 2
      for divisor * divisor <= value && value % divisor != 0 {
        divisor += 1
      }
      if divisor * divisor > value {
        accepted = 0
      }
      base += 1
    }
    if accepted == 1 {
      found[total] = n
      total += 1
      oddCount += n % 2
    }
  }
  for mode := 0; mode < 2; mode++ {
    needed := count
    if mode == 1 {
      needed = odds
    }
    shown := 0
    for j := 0; j < total; j++ {
      term := found[j]
      if shown < needed && term % 2 >= mode {
        if shown > 0 {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, term)
        shown += 1
      }
    }
    out += "\\n"
  }
  out = fmt.Sprintf("%v%v", out, total)
  for part := 0; part < 2; part++ {
    amount := oddCount
    if part == 1 {
      amount = total - oddCount
    }
    twice := amount * 20000 + total
    rounded := twice / (2 * total)
    whole := rounded / 100
    tenths := rounded / 10 % 10
    units := rounded % 10
    out += " "
    out = fmt.Sprintf("%v%v", out, whole)
    out += "."
    out = fmt.Sprintf("%v%v%v", out, tenths, units)
    out += "%"
  }
  return out
}`,
  rust: `fn nonprimes(limit: i64, count: i64, odds: i64) -> String {
  let mut out = String::new();
  let mut total = 0;
  let mut oddCount = 0;
  let mut found = vec![0; (limit + 1) as usize];
  for n in 2..limit + 1 {
    let mut high = 0;
    let mut place = 1;
    let mut rest = n;
    while rest > 0 {
      if rest % 10 > high {
        high = rest % 10;
      }
      rest = rest / 10;
      if rest > 0 {
        place = place * 10;
      }
    }
    let mut base = high + 1;
    let mut upper = n;
    if upper < 10 {
      upper = 10;
    }
    if n > 10 && n % 10 == 0 {
      upper = 0;
    }
    let mut accepted = 1;
    while base <= upper && accepted == 1 {
      let mut value = 0;
      let mut step = place;
      while step > 0 {
        value = value * base + n / step % 10;
        step = step / 10;
      }
      let mut divisor = 2;
      while divisor * divisor <= value && value % divisor != 0 {
        divisor += 1;
      }
      if divisor * divisor > value {
        accepted = 0;
      }
      base += 1;
    }
    if accepted == 1 {
      found[(total) as usize] = n;
      total += 1;
      oddCount += n % 2;
    }
  }
  for mode in 0..2 {
    let mut needed = count;
    if mode == 1 {
      needed = odds;
    }
    let mut shown = 0;
    for j in 0..total {
      let term = found[(j) as usize];
      if shown < needed && term % 2 >= mode {
        if shown > 0 {
          out.push_str(" ");
        }
        out = format!("{}{}", out, term);
        shown += 1;
      }
    }
    out.push_str("\\n");
  }
  out = format!("{}{}", out, total);
  for part in 0..2 {
    let mut amount = oddCount;
    if part == 1 {
      amount = total - oddCount;
    }
    let twice = amount * 20000 + total;
    let rounded = twice / (2 * total);
    let whole = rounded / 100;
    let tenths = rounded / 10 % 10;
    let units = rounded % 10;
    out.push_str(" ");
    out = format!("{}{}", out, whole);
    out.push_str(".");
    out = format!("{}{}{}", out, tenths, units);
    out.push_str("%");
  }
  return out;
}`,
};
export const numeralBases = [pan];
