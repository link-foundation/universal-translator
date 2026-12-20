// The largest possible candidate uses each of the digits 2..9 once,
// in descending order. The oracle searches only permutations, and
// groups consecutive digit windows by length.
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
// Counts by digit length, followed by the total, from the pinned revision.
// A repeated digit already repeats a product of length one. Zero and one
// also repeat products in a longer window. Only 2..9 need permuting.
const counts = [10, 56, 328, 1540, 5514, 13956, 21596, 14256, 57256];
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
          ...counts,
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

function count_colorful(prefix, left, available) {
  if (left === 0) {
    if (colorful(prefix)) {
      return 1;
    }
    return 0;
  }
  let count = 0;
  let bit = 1;
  for (let d = 2; d < 10; d++) {
    if (Math.floor(available / bit) % 2 === 1) {
      count += count_colorful(prefix * 10 + d, left - 1, available - bit);
    }
    bit *= 2;
  }
  return count;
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
    let total = 10;
    out += "10 ";
    for (let n = 2; n <= 8; n++) {
      const count = count_colorful(0, n, 255);
      total += count;
      out = \`\${out}\${count} \`;
    }
    out = \`\${out}\${total} \`;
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

def count_colorful(value, scale, limit):
    if scale == limit:
        if colorful(value):
            return 1
        return 0
    count = 0
    for d in range(2, 10):
        suffix = value
        while suffix > 0 and suffix % 10 != d:
            suffix = suffix // 10
        if suffix == 0:
            count += count_colorful(d * scale + value, scale * 10, limit)
    return count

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
        limit = 100
        total = 10
        out += "10 "
        while limit <= 100000000:
            count = count_colorful(0, 1, limit)
            out = f"{out}{count} "
            total += count
            limit *= 10
        out = f"{out}{total} "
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

func count_colorful(prefix int, digits int, mask int) int {
    if digits == 0 {
        if colorful(prefix) {
            return 1
        }
        return 0
    }
    count := 0
    bit := 128
    d := 9
    for d >= 2 {
        if mask / bit % 2 == 0 {
            count += count_colorful(prefix * 10 + d, digits - 1, mask + bit)
        }
        bit = bit / 2
        d--
    }
    return count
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
        total := 10
        out += "10 "
        for n := 2; n <= 8; n++ {
            count := count_colorful(0, n, 0)
            total += count
            out = fmt.Sprintf("%v%v ", out, count)
        }
        out = fmt.Sprintf("%v%v ", out, total)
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

fn count_colorful(value: i64, left: i64) -> i64 {
    if left == 0 {
        if colorful(value) {
            return 1;
        }
        return 0;
    }
    let mut count = 0;
    for digit in 2..10 {
        let mut rest = value;
        while rest > 0 && rest % 10 != digit {
            rest = rest / 10;
        }
        if rest == 0 {
            count += count_colorful(value * 10 + digit, left - 1);
        }
    }
    return count;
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
        let mut total = 10;
        out.push_str("10 ");
        for n in 2..9 {
            let count = count_colorful(0, n);
            total += count;
            out = format!("{}{} ", out, count);
        }
        out = format!("{}{} ", out, total);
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
