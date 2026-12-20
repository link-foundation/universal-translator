// The largest possible candidate uses each of the digits 2..9 once,
// in descending order. The oracle searches only permutations, and
// compares digit windows by length instead of by starting position.
function distinct(n) {
  const digits = [...String(n)].map(Number);
  const seen = new Set();
  for (let w = 1; w <= digits.length; w++) {
    for (let i = 0; i + w <= digits.length; i++) {
      seen.add(digits.slice(i, i + w).reduce((a, b) => a * b, 1));
    }
  }
  return seen.size === (digits.length * (digits.length + 1)) / 2;
}
function greatest(prefix, remaining) {
  if (!remaining.length) {
    return distinct(prefix) ? prefix : 0;
  }
  for (const d of remaining) {
    const found = greatest(prefix * 10 + Number(d), remaining.replace(d, ''));
    if (found) {
      return found;
    }
  }
  return 0;
}
const maximum = greatest(0, '98765432');
const examples = [24753, 2346, 0, 1, 77, 102, 98765432, maximum];
const colorful = {
  pageid: 14176,
  revision: 420549,
  name: 'colorful_report',
  inputs: examples.map((v) => [v, v === 24753 ? 1 : 0]),
  expected: examples.map((v) => {
    const mark = distinct(v) ? 1 : 0;
    return v === 24753
      ? [
          ...Array.from({ length: 100 }, (_, i) => i).filter(distinct),
          maximum,
          mark,
        ].join(' ')
      : mark;
  }),
  javascript: `function colorful(value) {
  const products = new Array(36).fill(0);
  let length = 0;
  let suffix = value;
  if (value > 98765432) {
    return false;
  }
  while (suffix > 0) {
    let n = suffix;
    let product = 1;
    while (n > 0) {
      product *= n % 10;
      for (let i = 0; i < length; i++) {
        if (products[i] === product) {
          return false;
        }
      }
      products[length] = product;
      length++;
      n = Math.floor(n / 10);
    }
    suffix = Math.floor(suffix / 10);
  }
  return true;
}

function colorful_report(sample, show) {
  let out = "";
  if (show === 1) {
    for (let i = 0; i < 100; i++) {
      if (colorful(i)) {
        out = \`\${out}\${i} \`;
      }
    }
    let largest = 98765432;
    while (!colorful(largest)) {
      largest--;
    }
    out = \`\${out}\${largest} \`;
  }
  if (colorful(sample)) {
    out += "1";
  } else {
    out += "0";
  }
  return out;
}`,
  python: `def colorful(value):
    if value > 98765432:
        return False
    digits = [0] * 8
    n = 0
    rest = value
    while rest > 0:
        digits[n] = rest % 10
        rest = rest // 10
        n += 1
    seen = [0] * 36
    size = 0
    for i in range(n):
        term = 1
        for j in range(i, n):
            term *= digits[j]
            for k in range(size):
                if term == seen[k]:
                    return False
            seen[size] = term
            size += 1
    return True

def colorful_report(sample, show):
    out = ""
    if show == 1:
        for i in range(100):
            if colorful(i):
                out = f"{out}{i} "
        largest = 98765432
        while not colorful(largest):
            largest -= 1
        out = f"{out}{largest} "
    if colorful(sample):
        out += "1"
    else:
        out += "0"
    return out`,
  go: `func colorful(value int) bool {
    if value > 98765432 {
        return false
    }
    seen := make([]int, 36)
    count := 0
    power := 1
    for power <= value {
        product := 1
        for scale := power; scale <= value; scale *= 10 {
            product *= (value / scale) % 10
            for j := 0; j < count; j++ {
                if seen[j] == product {
                    return false
                }
            }
            seen[count] = product
            count++
        }
        power *= 10
    }
    return true
}

func colorful_report(sample int, show int) string {
    out := ""
    if show == 1 {
        for i := 0; i < 100; i++ {
            if colorful(i) {
                out = fmt.Sprintf("%v%v ", out, i)
            }
        }
        largest := 98765432
        for !colorful(largest) {
            largest--
        }
        out = fmt.Sprintf("%v%v ", out, largest)
    }
    if colorful(sample) {
        out += "1"
    } else {
        out += "0"
    }
    return out
}`,
  rust: `fn colorful(value: i64) -> bool {
    if value > 98765432 {
        return false;
    }
    let mut products = vec![0; 36];
    let mut count = 0;
    let mut n = value;
    let mut tails = vec![1; 8];
    let mut length = 0;
    while n > 0 {
        let digit = n % 10;
        length += 1;
        for i in 0..length {
            let item = tails[i as usize] * digit;
            tails[i as usize] = item;
            for k in 0..count {
                if products[k as usize] == item {
                    return false;
                }
            }
            products[count as usize] = item;
            count += 1;
        }
        n = n / 10;
    }
    return true;
}

fn colorful_report(sample: i64, show: i64) -> String {
    let mut out = String::new();
    if show == 1 {
        for i in 0..100 {
            if colorful(i) {
                out = format!("{}{} ", out, i);
            }
        }
        let mut largest = 98765432;
        while !colorful(largest) {
            largest -= 1;
        }
        out = format!("{}{} ", out, largest);
    }
    if colorful(sample) {
        out.push_str("1");
    } else {
        out.push_str("0");
    }
    return out;
}`,
};
export const colorfulProducts = [colorful];
