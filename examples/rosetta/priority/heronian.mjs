// The oracle uses the squared cross product and sorts tuples. The four programs
// use Heron's formula and order integers containing area, perimeter, c and a.
// For a <= b <= c <= 200, each side fits in 8 bits and the perimeter in 10.
function expected([limit]) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const rows = [];
  for (let a = 1; a <= limit; a++) {
    for (let b = a; b <= limit; b++) {
      for (let c = b; c <= limit && c < a + b; c++) {
        const dot = a * a + b * b - c * c;
        const area = Math.sqrt(4 * a * a * b * b - dot * dot) / 4;
        if (Number.isInteger(area) && gcd(gcd(a, b), c) === 1) {
          rows.push([a, b, c, a + b + c, area]);
        }
      }
    }
  }
  if (limit > 200 || rows.length > limit * limit) {
    throw new Error('Triangle table exceeds the tested bounds');
  }
  rows.sort((a, b) => a[4] - b[4] || a[3] - b[3] || a[2] - b[2] || a[0] - b[0]);
  return [
    rows.length,
    ...rows.slice(0, 10).map((row) => row.join(' ')),
    ...rows.filter((row) => row[4] === 210).map((row) => row.join(' ')),
  ].join('\n');
}

const inputs = [[4], [5], [10], [200]];
export const heronian = {
  pageid: 10475,
  revision: 417362,
  name: 'heronians',
  inputs,
  expected: inputs.map(expected),
  javascript: `function heron(a, b, c) {
  const p = a + b + c;
  if (p % 2 !== 0) return 0;
  const s = Math.trunc(p / 2);
  const square = s * (s - a) * (s - b) * (s - c);
  let lo = 1;
  let hi = a * b;
  while (lo <= hi) {
    const mid = Math.trunc((lo + hi) / 2);
    if (mid * mid === square) return mid;
    if (mid * mid < square) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return 0;
}

function divisor(x, y) {
  while (y > 0) {
    const r = x % y;
    x = y;
    y = r;
  }
  return x;
}

function heronians(limit) {
  const keys = new Array(limit * limit).fill(0);
  let count = 0;
  for (let a = 1; a <= limit; a++) {
    for (let b = a; b <= limit; b++) {
      const common = divisor(a, b);
      let c = b + a % 2;
      while (c <= limit && c < a + b) {
        const area = heron(a, b, c);
        if (area > 0 && divisor(common, c) === 1) {
          const key = ((area * 1024 + a + b + c) * 256 + c) * 256 + a;
          let pos = count;
          while (pos > 0 && keys[pos - 1] > key) {
            keys[pos] = keys[pos - 1];
            pos--;
          }
          keys[pos] = key;
          count++;
        }
        c += 2;
      }
    }
  }
  let out = \`\${count}\`;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      const row = keys[i];
      const first = row % 256;
      const last = Math.trunc(row / 256) % 256;
      const perimeter = Math.trunc(row / 65536) % 1024;
      const middle = perimeter - first - last;
      const value = Math.trunc(row / 67108864);
      if ((pass === 0 && i < 10) || (pass === 1 && value === 210)) {
        out = \`\${out}\\n\${first} \${middle} \${last} \${perimeter} \${value}\`;
      }
    }
  }
  return out;
}`,
  python: `def heron(a, b, c):
    s = (a + b + c) // 2
    if 2 * s != a + b + c:
        return 0
    square = s * (s - a) * (s - b) * (s - c)
    lower = 0
    upper = a * b + 1
    while lower + 1 < upper:
        mid = (lower + upper) // 2
        if mid * mid <= square:
            lower = mid
        else:
            upper = mid
    if lower * lower == square:
        return lower
    return 0

def divisor(x, y):
    if y == 0:
        return x
    return divisor(y, x % y)

def heronians(limit):
    table = [0] * (limit * limit)
    count = 0
    for c in range(1, limit + 1):
        for b in range(1, c + 1):
            a = c - b + 2
            while a <= b:
                area = heron(a, b, c)
                if area > 0 and divisor(c, divisor(a, b)) == 1:
                    table[count] = area * 67108864 + (a + b + c) * 65536 + 256 * c + a
                    count += 1
                a += 2
    first = f"{count}"
    special = ""
    for i in range(count):
        best = i
        for j in range(i + 1, count):
            if table[j] < table[best]:
                best = j
        row = table[best]
        table[best] = table[i]
        table[i] = row
        x = row % 256
        z = row // 256 % 256
        p = row // 65536 % 1024
        y = p - x - z
        value = row // 67108864
        if i < 10:
            first = f"{first}\\n{x} {y} {z} {p} {value}"
        if value == 210:
            special = f"{special}\\n{x} {y} {z} {p} {value}"
    return first + special`,
  go: `func heron(a int, b int, c int) int {
    total := a + b + c
    if total % 2 != 0 {
        return 0
    }
    half := total / 2
    product := half * (half - a) * (half - b) * (half - c)
    left := 1
    right := a * b + 1
    for left < right {
        mid := (left + right) / 2
        if mid * mid < product {
            left = mid + 1
        } else {
            right = mid
        }
    }
    if left * left == product {
        return left
    }
    return 0
}

func divisor(x int, y int) int {
    for x != 0 {
        remainder := y % x
        y = x
        x = remainder
    }
    return y
}

func heronians(limit int) string {
    ordered := make([]int, limit * limit)
    count := 0
    for b := 1; b <= limit; b++ {
        for a := 1; a <= b; a++ {
            for c := b; c <= limit; c++ {
                if c < a + b {
                    area := heron(a, b, c)
                    if area > 0 && divisor(a, divisor(b, c)) == 1 {
                        key := (1024 * area + a + b + c) * 65536 + 256 * c + a
                        k := count
                        for k > 0 && ordered[k - 1] > key {
                            ordered[k] = ordered[k - 1]
                            k--
                        }
                        ordered[k] = key
                        count++
                    }
                }
            }
        }
    }
    out := fmt.Sprintf("%v", count)
    extra := ""
    for i := 0; i < count; i++ {
        packed := ordered[i]
        small := packed % 256
        large := packed / 256 % 256
        perimeter := packed / 65536 % 1024
        other := perimeter - small - large
        value := packed / 67108864
        if i < 10 {
            out = fmt.Sprintf("%v\\n%v %v %v %v %v", out, small, other, large, perimeter, value)
        }
        if value == 210 {
            extra = fmt.Sprintf("%v\\n%v %v %v %v %v", extra, small, other, large, perimeter, value)
        }
    }
    return out + extra
}`,
  rust: `fn heron(a: i64, b: i64, c: i64) -> i64 {
    let s = (a + b + c) / 2;
    if s * 2 != a + b + c {
        return 0;
    }
    let square = s * (s - c) * (s - a) * (s - b);
    let mut lo = 1;
    let mut hi = a * b;
    while lo <= hi {
        let t = (lo + hi) / 2;
        if square == t * t {
            return t;
        }
        if square < t * t {
            hi = t - 1;
        } else {
            lo = t + 1;
        }
    }
    0
}

fn divisor(x: i64, y: i64) -> i64 {
    if y == 0 {
        return x;
    }
    divisor(y, x % y)
}

fn heronians(limit: i64) -> String {
    let mut table = vec![0; (limit * limit) as usize];
    let mut count = 0;
    for c in 1..(limit + 1) {
        for a in 1..(c + 1) {
            let mut b = a;
            while b <= c {
                if a + b > c {
                    let area = heron(a, b, c);
                    if area > 0 && divisor(divisor(c, a), b) == 1 {
                        let code = ((area * 1024 + a + b + c) * 256 + c) * 256 + a;
                        let mut j = count;
                        while j > 0 && table[(j - 1) as usize] > code {
                            table[j as usize] = table[(j - 1) as usize];
                            j -= 1;
                        }
                        table[j as usize] = code;
                        count += 1;
                    }
                }
                b += 1;
            }
        }
    }
    let mut out = format!("{}", count);
    for pass in 0..2 {
        for i in 0..count {
            let key = table[i as usize];
            let x = key % 256;
            let z = key / 256 % 256;
            let p = key / 65536 % 1024;
            let y = p - x - z;
            let value = key / 67108864;
            if (pass == 0 && i < 10) || (pass == 1 && value == 210) {
                out = format!("{}\\n{} {} {} {} {}", out, x, y, z, p, value);
            }
        }
    }
    out
}`,
};
