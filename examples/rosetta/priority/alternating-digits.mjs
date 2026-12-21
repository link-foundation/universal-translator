// Emit three lists, then the requested ordinal, count and maximum.
// In the summary each decimal value is paired with its native radix.
// Construct the independent reference by parsing repeated digit pairs.
const queries = [
  [10, Number.MAX_SAFE_INTEGER, 600],
  [7, Number.MAX_SAFE_INTEGER, 600],
  [10, 101, 1],
  [7, 2350, 8],
];
function reference([base, max, k]) {
  const groups = [[], [], []];
  const values = [];
  for (let width = 3; width <= max.toString(base).length; width++) {
    for (let a = 1; a < base; a++) {
      for (let b = 0; b < base; b++) {
        if (a === b) {
          continue;
        }
        const value = Number.parseInt(
          (String(a) + String(b)).repeat(width).slice(0, width),
          base
        );
        if (value > max) {
          continue;
        }
        values.push(value);
        if (width <= 4) {
          groups[width - 3].push(value);
        }
        if (
          width === 3 &&
          Array.from(
            { length: Math.floor(Math.sqrt(value)) - 1 },
            (_, i) => i + 2
          ).every((p) => value % p !== 0)
        ) {
          groups[2].push(value);
        }
      }
    }
  }
  return [
    ...groups.map((group) => group.join(' ')),
    ...[values[k - 1], values.length, values.at(-1)].map(
      (v) => `${v} ${v.toString(base)}`
    ),
  ].join(' | ');
}
const undulating = {
  pageid: 18712,
  revision: 417703,
  name: 'undulating',
  inputs: queries,
  expected: queries.map(reference),
  javascript: `function pair(value, base) {
  let n = value;
  let digits = "";
  while (n > 0) {
    const d = n % base;
    digits = \`\${d}\${digits}\`;
    n = Math.floor(n / base);
  }
  return \`\${value} \${digits}\`;
}

function undulating(base, limit, ordinal) {
  let triples = "";
  let quads = "";
  let primes = "";
  let count = 0;
  let largest = 0;
  let selected = 0;
  let width = 3;
  let more = true;
  while (more) {
    more = false;
    for (let a = 1; a < base; a++) {
      for (let b = 0; b < base; b++) {
        if (a !== b) {
          let value = 0;
          let valid = true;
          for (let i = 0; i < width; i++) {
            let digit = a;
            if (i % 2 === 1) {
              digit = b;
            }
            if (value > Math.floor((limit - digit) / base)) {
              valid = false;
            } else {
              value = value * base + digit;
            }
          }
          if (valid) {
            more = true;
            count++;
            largest = value;
            if (count === ordinal) {
              selected = value;
            }
            if (width === 3) {
              if (count > 1) {
                triples += " ";
              }
              triples = \`\${triples}\${value}\`;
              let divisor = 2;
              while (divisor * divisor <= value && value % divisor !== 0) {
                divisor++;
              }
              if (divisor * divisor > value) {
                if (primes !== "") {
                  primes += " ";
                }
                primes = \`\${primes}\${value}\`;
              }
            }
            if (width === 4) {
              if (quads !== "") {
                quads += " ";
              }
              quads = \`\${quads}\${value}\`;
            }
          }
        }
      }
    }
    width++;
  }
  return triples + " | " + quads + " | " + primes + " | " + pair(selected, base) + " | " + pair(count, base) + " | " + pair(largest, base);
}`,
  python: `def pair(value, base):
    n = value
    digits = ""
    while n > 0:
        remainder = n % base
        digits = f"{remainder}{digits}"
        n = n // base
    return f"{value} {digits}"

def undulating(base, limit, ordinal):
    triples = ""
    quads = ""
    primes = ""
    largest = 0
    selected = 0
    count = 0
    width = 3
    minimum = base * base
    while minimum <= limit:
        for first in range(1, base):
            for second in range(base):
                if first != second:
                    number = first * base + second
                    pos = 2
                    while pos < width:
                        digit = first
                        if pos % 2 == 1:
                            digit = second
                        number = base * number + digit
                        pos += 1
                    if number <= limit:
                        count += 1
                        largest = number
                        if count == ordinal:
                            selected = number
                        if width == 3:
                            if triples != "":
                                triples += " "
                            triples = f"{triples}{number}"
                            prime = True
                            d = 2
                            while d * d <= number:
                                if number % d == 0:
                                    prime = False
                                d += 1
                            if prime:
                                if primes != "":
                                    primes += " "
                                primes = f"{primes}{number}"
                        if width == 4:
                            if quads != "":
                                quads += " "
                            quads = f"{quads}{number}"
        minimum *= base
        width += 1
    return triples + " | " + quads + " | " + primes + " | " + pair(selected, base) + " | " + pair(count, base) + " | " + pair(largest, base)`,
  go: `func pair(value int, base int) string {
    n := value
    digits := ""
    for n > 0 {
        d := n % base
        digits = fmt.Sprintf("%v%v", d, digits)
        n = n / base
    }
    return fmt.Sprintf("%v %v", value, digits)
}

func undulating(base int, limit int, ordinal int) string {
    triples := ""
    quads := ""
    primes := ""
    count := 0
    largest := 0
    chosen := 0
    width := 3
    unit := base * base
    for unit <= limit {
        for prefix := base; prefix < base * base; prefix++ {
            a := prefix / base
            b := prefix % base
            if a != b {
                v := prefix
                for pos := 2; pos < width; pos++ {
                    v = v * base + a
                    temp := a
                    a = b
                    b = temp
                }
                if v <= limit {
                    largest = v
                    count++
                    if count == ordinal {
                        chosen = v
                    }
                    if width == 3 {
                        if count > 1 {
                            triples += " "
                        }
                        triples = fmt.Sprintf("%v%v", triples, v)
                        d := 2
                        for d * d <= v && v % d != 0 {
                            d++
                        }
                        if d * d > v {
                            if primes != "" {
                                primes += " "
                            }
                            primes = fmt.Sprintf("%v%v", primes, v)
                        }
                    }
                    if width == 4 {
                        if quads != "" {
                            quads += " "
                        }
                        quads = fmt.Sprintf("%v%v", quads, v)
                    }
                }
            }
        }
        width++
        unit *= base
    }
    return triples + " | " + quads + " | " + primes + " | " + pair(chosen, base) + " | " + pair(count, base) + " | " + pair(largest, base)
}`,
  rust: `fn pair(value: i64, base: i64) -> String {
    let mut rest = value;
    let mut digits = String::new();
    while rest > 0 {
        let digit = rest % base;
        digits = format!("{}{}", digit, digits);
        rest = rest / base;
    }
    return format!("{} {}", value, digits);
}

fn undulating(base: i64, limit: i64, ordinal: i64) -> String {
    let mut triples = String::new();
    let mut quads = String::new();
    let mut primes = String::new();
    let mut chosen = 0;
    let mut count = 0;
    let mut largest = 0;
    let mut width = 3;
    let mut bound = base * base;
    while bound <= limit {
        for a in 1..base {
            for b in 0..base {
                if a != b {
                    let mut value = 0;
                    for _i in 0..width / 2 {
                        value = value * base * base + a * base + b;
                    }
                    if width % 2 == 1 {
                        value = value * base + a;
                    }
                    if value <= limit {
                        largest = value;
                        count += 1;
                        if count == ordinal {
                            chosen = value;
                        }
                        if width == 3 {
                            if count > 1 {
                                triples.push_str(" ");
                            }
                            triples = format!("{}{}", triples, value);
                            let mut prime = true;
                            let mut d = 2;
                            while d * d <= value {
                                if value % d == 0 {
                                    prime = false;
                                }
                                d += 1;
                            }
                            if prime {
                                if primes != "" {
                                    primes.push_str(" ");
                                }
                                primes = format!("{}{}", primes, value);
                            }
                        }
                        if width == 4 {
                            if quads != "" {
                                quads.push_str(" ");
                            }
                            quads = format!("{}{}", quads, value);
                        }
                    }
                }
            }
        }
        bound *= base;
        width += 1;
    }
    let mut out = triples;
    out.push_str(" | ");
    out.push_str(&quads);
    out.push_str(" | ");
    out.push_str(&primes);
    out.push_str(" | ");
    out.push_str(&pair(chosen, base));
    out.push_str(" | ");
    out.push_str(&pair(count, base));
    out.push_str(" | ");
    out.push_str(&pair(largest, base));
    return out;
}`,
};
export const alternatingDigits = [undulating];
