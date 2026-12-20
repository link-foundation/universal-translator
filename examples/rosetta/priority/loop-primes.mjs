// The oracle finds the next prime strictly after each doubled prime.
// The programs modify a running index inside the loop and increment it
// normally at the end of each iteration.
function prime(n) {
  if (n < 2 || n % 2 === 0) {
    return n === 2;
  }
  for (let d = 3; d * d <= n; d += 2) {
    if (n % d === 0) {
      return false;
    }
  }
  return true;
}
function expected([start, limit]) {
  const lines = [];
  let n = start;
  for (let i = 1; i <= limit; i++) {
    while (!prime(n)) {
      n++;
    }
    const grouped = String(n).replace(/\B(?=(?:[0-9]{3})+$)/gu, ',');
    lines.push(`${i} ${grouped}`);
    n = 2 * n + 1;
  }
  return lines.join('\n');
}
const inputs = [
  [1, 4],
  [997, 2],
  [42, 42],
];
export const loopPrimes = {
  pageid: 11872,
  revision: 419476,
  name: 'jumping',
  inputs,
  expected: inputs.map(expected),
  javascript: `function isprime(n) {
  if (n < 2) return 0;
  if (n < 4) return 1;
  if (n % 2 === 0 || n % 3 === 0) return 0;
  let d = 5;
  while (d * d <= n) {
    if (n % d === 0 || n % (d + 2) === 0) return 0;
    d += 6;
  }
  return 1;
}

function grouped(n) {
  let text = "";
  let k = 0;
  while (n > 0) {
    if (k === 3) {
      text = "," + text;
      k = 0;
    }
    const digit = n % 10;
    text = \`\${digit}\${text}\`;
    n = Math.trunc(n / 10);
    k++;
  }
  return text;
}

function jumping(start, limit) {
  let out = "";
  let found = 0;
  let i = start;
  while (found < limit) {
    if (isprime(i) === 1) {
      if (found > 0) out += "\\n";
      found++;
      const number = grouped(i);
      out = \`\${out}\${found} \${number}\`;
      i += i;
    }
    i++;
  }
  return out;
}`,
  python: `def isprime(n):
    if n < 2:
        return 0
    if n == 2 or n == 3:
        return 1
    if n % 2 == 0 or n % 3 == 0:
        return 0
    d = 5
    step = 2
    while d * d <= n:
        if n % d == 0:
            return 0
        d += step
        step = 6 - step
    return 1

def grouped(n):
    suffix = ""
    while n >= 1000:
        group = n % 1000
        a = group // 100
        b = group // 10 % 10
        c = group % 10
        suffix = f",{a}{b}{c}{suffix}"
        n = n // 1000
    return f"{n}{suffix}"

def jumping(start, limit):
    index = start
    out = ""
    count = 0
    while count < limit:
        if isprime(index) == 1:
            if count != 0:
                out += "\\n"
            count += 1
            text = grouped(index)
            out = f"{out}{count} {text}"
            index += index
        index += 1
    return out`,
  go: `func isprime(n int) int {
    if n < 2 {
        return 0
    }
    if n <= 3 {
        return 1
    }
    if n % 2 == 0 || n % 3 == 0 {
        return 0
    }
    d := 5
    for d * d <= n {
        if n % d == 0 {
            return 0
        }
        d += 2
        if n % d == 0 {
            return 0
        }
        d += 4
    }
    return 1
}

func grouped(n int) string {
    out := ""
    remaining := n
    for remaining >= 1000 {
        part := remaining % 1000
        out = fmt.Sprintf("%v%v", part, out)
        if part < 100 {
            out = "0" + out
        }
        if part < 10 {
            out = "0" + out
        }
        out = "," + out
        remaining = remaining / 1000
    }
    return fmt.Sprintf("%v%v", remaining, out)
}

func jumping(start int, limit int) string {
    count := 0
    out := ""
    n := start
    for count < limit {
        if isprime(n) == 1 {
            if count > 0 {
                out += "\\n"
            }
            count++
            text := grouped(n)
            out = fmt.Sprintf("%v%v %v", out, count, text)
            n += n
        }
        n++
    }
    return out
}`,
  rust: `fn isprime(n: i64) -> i64 {
    if n < 2 {
        return 0;
    }
    if n == 2 || n == 3 {
        return 1;
    }
    if n % 2 == 0 || n % 3 == 0 {
        return 0;
    }
    let mut d = 5;
    while d * d <= n {
        if n % d == 0 || n % (d + 2) == 0 {
            return 0;
        }
        d += 6;
    }
    1
}

fn grouped(n: i64) -> String {
    let mut remaining = n;
    let mut result = String::new();
    let mut position = 0;
    while remaining > 0 {
        let digit = remaining % 10;
        result = format!("{}{}", digit, result);
        remaining = remaining / 10;
        position += 1;
        if position % 3 == 0 && remaining > 0 {
            result = format!(",{}", result);
        }
    }
    result
}

fn jumping(start: i64, limit: i64) -> String {
    let mut index = start;
    let mut count = 0;
    let mut out = String::new();
    while count < limit {
        if isprime(index) == 1 {
            count += 1;
            if count > 1 {
                out.push_str("\\n");
            }
            let value = grouped(index);
            out = format!("{}{} {}", out, count, value);
            index += index;
        }
        index += 1;
    }
    out
}`,
};
