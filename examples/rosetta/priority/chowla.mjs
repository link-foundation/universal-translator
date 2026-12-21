// Independent divisor enumeration and known counts at powers of ten.
const rows = Array.from({ length: 37 }, (_, i) => {
  const n = i + 1;
  let sum = 0;
  for (let d = 2; d < n; d++) {
    if (n % d === 0) {
      sum += d;
    }
  }
  return [n, sum].join(' ');
});

// Sieve counts at i and floor(limit/i), for i through sqrt(limit).
// For each prime p identified by chowla, remove multiples starting at p²
// whose least prime divisor is p. Update in descending argument order.
//
// For even perfect 2^k m with odd m, the divisor sum identity forces
// m=(2^(k+1)-1)t and sigma(m)=m+t. Thus t=1, or t and 1 already give
// too many proper divisors. For odd perfect n, sigma(n) is twice an odd
// number. Exactly one prime has odd exponent and that prime is 1 mod 4
// (otherwise its geometric sum is divisible by 4). Write n=q*s². Then
// q divides s or, by multiplicativity, sigma(s²). Both are <= sigma(s²).
// Check every such candidate using the same divisor sum function.
export const chowla = {
  pageid: 12268,
  revision: 419029,
  name: 'divisorsums',
  inputs: [[10000000, 35000000]],
  expected: [
    [
      ...rows,
      '100 25',
      '1,000 168',
      '10,000 1,229',
      '100,000 9,592',
      '1,000,000 78,498',
      '10,000,000 664,579',
      '6 28 496 8,128 33,550,336 <= 35,000,000',
    ].join('\n'),
  ],
  javascript: `function chowla(n) {
  if (n === 1) {
    return 0;
  }
  let sum = 0;
  let d = 2;
  while (d * d <= n) {
    if (n % d === 0) {
      sum += d;
      if (d * d < n) {
        sum += Math.floor(n / d);
      }
    }
    d += 1;
  }
  return sum;
}

function grouped(n) {
  let text = "";
  let x = n;
  let digits = 0;
  while (x > 0) {
    if (digits === 3) {
      text = \`,\${text}\`;
      digits = 0;
    }
    const unit = x % 10;
    text = \`\${unit}\${text}\`;
    x = Math.floor(x / 10);
    digits += 1;
  }
  if (n === 0) {
    return "0";
  }
  return text;
}

function primecount(limit) {
  let root = 1;
  while ((root + 1) * (root + 1) <= limit) {
    root += 1;
  }
  let small = new Array(root + 1).fill(0);
  let large = new Array(root + 1).fill(0);
  for (let i = 1; i < root + 1; i++) {
    small[i] = i - 1;
    large[i] = Math.floor(limit / i) - 1;
  }
  for (let p = 2; p < root + 1; p++) {
    if (chowla(p) === 0) {
      const before = small[p - 1];
      let j = 1;
      while (j <= root && Math.floor(limit / j) >= p * p) {
        const multiple = p * j;
        const reduced = Math.floor(limit / multiple);
        let total = 0;
        if (reduced <= root) {
          total = small[reduced];
        } else {
          total = large[multiple];
        }
        large[j] -= total - before;
        j += 1;
      }
      let cursor = root;
      while (cursor >= p * p) {
        const removed = small[Math.floor(cursor / p)] - before;
        small[cursor] -= removed;
        cursor -= 1;
      }
    }
  }
  return large[1];
}

function divisorsums(limit, ceiling) {
  let out = "";
  for (let n = 1; n < 38; n++) {
    const amount = chowla(n);
    out = \`\${out}\${n} \${amount}\\n\`;
  }
  let bound = 100;
  while (bound <= limit) {
    const heading = grouped(bound);
    const result = grouped(primecount(bound));
    out = \`\${out}\${heading} \${result}\\n\`;
    bound *= 10;
  }
  let power = 2;
  while (power * (power * 2 - 1) <= ceiling) {
    const even = power * (power * 2 - 1);
    if (chowla(even) === even - 1) {
      const number = grouped(even);
      out = \`\${out}\${number}\`;
      out += " ";
    }
    power *= 2;
  }
  let odd = 1;
  while (5 * odd * odd <= ceiling) {
    const square = odd * odd;
    let sigma = chowla(square) + square + 1;
    if (square === 1) {
      sigma = 1;
    }
    let q = 5;
    while (q <= sigma && q * square <= ceiling) {
      if ((sigma % q === 0 || odd % q === 0) && chowla(q) === 0) {
        const candidate = q * square;
        if (chowla(candidate) === candidate - 1) {
          const found = grouped(candidate);
          out = \`\${out}\${found}\`;
          out += " ";
        }
      }
      q += 4;
    }
    odd += 2;
  }
  const end = grouped(ceiling);
  out = \`\${out}<= \${end}\`;
  return out;
}`,
  python: `def chowla(n):
    if n == 1:
        return 0
    sum = 0
    d = 2
    while d * d <= n:
        if n % d == 0:
            sum += d
            if d * d < n:
                sum += (n // d)
        d += 1
    return sum

def grouped(n):
    text = ""
    x = n
    digits = 0
    while x > 0:
        if digits == 3:
            text = f",{text}"
            digits = 0
        unit = x % 10
        text = f"{unit}{text}"
        x = x // 10
        digits += 1
    if n == 0:
        return "0"
    return text

def primecount(limit):
    root = 1
    while (root + 1) * (root + 1) <= limit:
        root += 1
    small = [0] * (root + 1)
    large = [0] * (root + 1)
    for i in range(1, root + 1):
        small[i] = i - 1
        large[i] = (limit // i) - 1
    for p in range(2, root + 1):
        if chowla(p) == 0:
            before = small[p - 1]
            j = 1
            while j <= root and (limit // j) >= p * p:
                multiple = p * j
                reduced = limit // multiple
                total = 0
                if reduced <= root:
                    total = small[reduced]
                else:
                    total = large[multiple]
                large[j] -= total - before
                j += 1
            cursor = root
            while cursor >= p * p:
                removed = small[cursor // p] - before
                small[cursor] -= removed
                cursor -= 1
    return large[1]

def divisorsums(limit, ceiling):
    out = ""
    for n in range(1, 38):
        amount = chowla(n)
        out = f"{out}{n} {amount}\\n"
    bound = 100
    while bound <= limit:
        heading = grouped(bound)
        result = grouped(primecount(bound))
        out = f"{out}{heading} {result}\\n"
        bound *= 10
    power = 2
    while power * (power * 2 - 1) <= ceiling:
        even = power * (power * 2 - 1)
        if chowla(even) == even - 1:
            number = grouped(even)
            out = f"{out}{number}"
            out += " "
        power *= 2
    odd = 1
    while 5 * odd * odd <= ceiling:
        square = odd * odd
        sigma = chowla(square) + square + 1
        if square == 1:
            sigma = 1
        q = 5
        while q <= sigma and q * square <= ceiling:
            if (sigma % q == 0 or odd % q == 0) and chowla(q) == 0:
                candidate = q * square
                if chowla(candidate) == candidate - 1:
                    found = grouped(candidate)
                    out = f"{out}{found}"
                    out += " "
            q += 4
        odd += 2
    end = grouped(ceiling)
    out = f"{out}<= {end}"
    return out`,
  go: `func chowla(n int) int {
  if n == 1 {
    return 0
  }
  sum := 0
  d := 2
  for d * d <= n {
    if n % d == 0 {
      sum += d
      if d * d < n {
        sum += (n / d)
      }
    }
    d += 1
  }
  return sum
}

func grouped(n int) string {
  text := ""
  x := n
  digits := 0
  for x > 0 {
    if digits == 3 {
      text = fmt.Sprintf(",%v", text)
      digits = 0
    }
    unit := x % 10
    text = fmt.Sprintf("%v%v", unit, text)
    x = x / 10
    digits += 1
  }
  if n == 0 {
    return "0"
  }
  return text
}

func primecount(limit int) int {
  root := 1
  for (root + 1) * (root + 1) <= limit {
    root += 1
  }
  small := make([]int, root + 1)
  large := make([]int, root + 1)
  for i := 1; i < root + 1; i++ {
    small[i] = i - 1
    large[i] = (limit / i) - 1
  }
  for p := 2; p < root + 1; p++ {
    if chowla(p) == 0 {
      before := small[p - 1]
      j := 1
      for j <= root && (limit / j) >= p * p {
        multiple := p * j
        reduced := limit / multiple
        total := 0
        if reduced <= root {
          total = small[reduced]
        } else {
          total = large[multiple]
        }
        large[j] -= total - before
        j += 1
      }
      cursor := root
      for cursor >= p * p {
        removed := small[cursor / p] - before
        small[cursor] -= removed
        cursor -= 1
      }
    }
  }
  return large[1]
}

func divisorsums(limit int, ceiling int) string {
  out := ""
  for n := 1; n < 38; n++ {
    amount := chowla(n)
    out = fmt.Sprintf("%v%v %v\\n", out, n, amount)
  }
  bound := 100
  for bound <= limit {
    heading := grouped(bound)
    result := grouped(primecount(bound))
    out = fmt.Sprintf("%v%v %v\\n", out, heading, result)
    bound *= 10
  }
  power := 2
  for power * (power * 2 - 1) <= ceiling {
    even := power * (power * 2 - 1)
    if chowla(even) == even - 1 {
      number := grouped(even)
      out = fmt.Sprintf("%v%v", out, number)
      out += " "
    }
    power *= 2
  }
  odd := 1
  for 5 * odd * odd <= ceiling {
    square := odd * odd
    sigma := chowla(square) + square + 1
    if square == 1 {
      sigma = 1
    }
    q := 5
    for q <= sigma && q * square <= ceiling {
      if (sigma % q == 0 || odd % q == 0) && chowla(q) == 0 {
        candidate := q * square
        if chowla(candidate) == candidate - 1 {
          found := grouped(candidate)
          out = fmt.Sprintf("%v%v", out, found)
          out += " "
        }
      }
      q += 4
    }
    odd += 2
  }
  end := grouped(ceiling)
  out = fmt.Sprintf("%v<= %v", out, end)
  return out
}`,
  rust: `fn chowla(n: i64) -> i64 {
  if n == 1 {
    return 0;
  }
  let mut sum = 0;
  let mut d = 2;
  while d * d <= n {
    if n % d == 0 {
      sum += d;
      if d * d < n {
        sum += (n / d);
      }
    }
    d += 1;
  }
  return sum;
}

fn grouped(n: i64) -> String {
  let mut text = String::from("");
  let mut x = n;
  let mut digits = 0;
  while x > 0 {
    if digits == 3 {
      text = format!(",{}", text);
      digits = 0;
    }
    let unit = x % 10;
    text = format!("{}{}", unit, text);
    x = x / 10;
    digits += 1;
  }
  if n == 0 {
    return String::from("0");
  }
  return text;
}

fn primecount(limit: i64) -> i64 {
  let mut root = 1;
  while (root + 1) * (root + 1) <= limit {
    root += 1;
  }
  let mut small = vec![0; (root + 1) as usize];
  let mut large = vec![0; (root + 1) as usize];
  for i in 1..root + 1 {
    small[i as usize] = i - 1;
    large[i as usize] = (limit / i) - 1;
  }
  for p in 2..root + 1 {
    if chowla(p) == 0 {
      let before = small[(p - 1) as usize];
      let mut j = 1;
      while j <= root && (limit / j) >= p * p {
        let multiple = p * j;
        let reduced = limit / multiple;
        let mut total = 0;
        if reduced <= root {
          total = small[reduced as usize];
        } else {
          total = large[multiple as usize];
        }
        large[j as usize] -= total - before;
        j += 1;
      }
      let mut cursor = root;
      while cursor >= p * p {
        let removed = small[(cursor / p) as usize] - before;
        small[cursor as usize] -= removed;
        cursor -= 1;
      }
    }
  }
  return large[1];
}

fn divisorsums(limit: i64, ceiling: i64) -> String {
  let mut out = String::from("");
  for n in 1..38 {
    let amount = chowla(n);
    out = format!("{}{} {}\\n", out, n, amount);
  }
  let mut bound = 100;
  while bound <= limit {
    let heading = grouped(bound);
    let result = grouped(primecount(bound));
    out = format!("{}{} {}\\n", out, heading, result);
    bound *= 10;
  }
  let mut power = 2;
  while power * (power * 2 - 1) <= ceiling {
    let even = power * (power * 2 - 1);
    if chowla(even) == even - 1 {
      let number = grouped(even);
      out = format!("{}{}", out, number);
      out.push_str(" ");
    }
    power *= 2;
  }
  let mut odd = 1;
  while 5 * odd * odd <= ceiling {
    let square = odd * odd;
    let mut sigma = chowla(square) + square + 1;
    if square == 1 {
      sigma = 1;
    }
    let mut q = 5;
    while q <= sigma && q * square <= ceiling {
      if (sigma % q == 0 || odd % q == 0) && chowla(q) == 0 {
        let candidate = q * square;
        if chowla(candidate) == candidate - 1 {
          let found = grouped(candidate);
          out = format!("{}{}", out, found);
          out.push_str(" ");
        }
      }
      q += 4;
    }
    odd += 2;
  }
  let end = grouped(ceiling);
  out = format!("{}<= {}", out, end);
  return out;
}`,
};
