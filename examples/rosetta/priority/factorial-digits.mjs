// For w digits a factorion cannot exceed w times (base-1)!.
// The bound eventually drops below the least w-digit number.
// Base twelve uses the requested decimal cutoff of 1499999.
// Check the sorted digit multisets by enumerating achievable
// sums and recomputing each candidate's digit factorial total.
function factorions([base, limit]) {
  const factorials = [1];
  for (let d = 1; d < base; d++) {
    factorials.push(d * factorials[d - 1]);
  }
  const values = [];
  let sums = new Set([0]);
  for (
    let w = 1;
    base ** (w - 1) <= Math.min(limit, w * factorials.at(-1));
    w++
  ) {
    const next = new Set();
    for (const s of sums) {
      for (const f of factorials) {
        if (s + f <= limit) {
          next.add(s + f);
        }
      }
    }
    for (const n of next) {
      const text = n.toString(base);
      if (
        text.length === w &&
        [...text].reduce((a, c) => a + factorials[parseInt(c, base)], 0) === n
      ) {
        values.push(n);
      }
    }
    sums = next;
  }
  return [values.length, ...values.sort((a, b) => a - b)].join(' ');
}
const bases = [
  [9, 100000000],
  [10, 100000000],
  [11, 100000000],
  [12, 1499999],
];
const factorion = {
  pageid: 12479,
  revision: 419051,
  inputs: bases,
  expected: bases.map(factorions),
  name: `factorions`,
  javascript: `function factorions(base, limit) {
  const factorial = new Array(base).fill(0);
  factorial[0] = 1;
  for (let d = 1; d < base; d++) {
    factorial[d] = d * factorial[d - 1];
  }
  const results = new Array(128).fill(0);
  let size = 0;
  let width = 1;
  let minimum = 1;
  while (minimum <= limit && minimum <= width * factorial[base - 1]) {
    const digits = new Array(width).fill(0);
    const frequency = new Array(base).fill(0);
    let active = 1;
    while (active === 1) {
      let total = 0;
      for (let j = 0; j < width; j++) {
        const key = digits[j];
        total += factorial[key];
        frequency[key] += 1;
      }
      let x = total;
      while (x > 0) {
        frequency[x % base] -= 1;
        x = Math.floor(x / base);
      }
      let good = 1;
      for (let r = 0; r < base; r++) {
        if (frequency[r] !== 0) {
          good = 0;
        }
        frequency[r] = 0;
      }
      if (total <= limit && good === 1) {
        let position = size;
        while (position > 0 && results[position - 1] > total) {
          results[position] = results[position - 1];
          position -= 1;
        }
        results[position] = total;
        size += 1;
      }
      let end = width - 1;
      while (end >= 0 && digits[end] === base - 1) {
        end -= 1;
      }
      if (end < 0) {
        active = 0;
      } else {
        const next = digits[end] + 1;
        for (let k = end; k < width; k++) {
          digits[k] = next;
        }
      }
    }
    width += 1;
    minimum = minimum * base;
  }
  let out = "";
  out = \`\${out}\${size}\`;
  for (let i = 0; i < size; i++) {
    const value = results[i];
    out += " ";
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def factorions(base, limit):
    factorial = [0] * (base)
    factorial[0] = 1
    for d in range(1, base):
        factorial[d] = d * factorial[d - 1]
    results = [0] * (128)
    size = 0
    width = 1
    minimum = 1
    while minimum <= limit and minimum <= width * factorial[base - 1]:
        digits = [0] * (width)
        frequency = [0] * (base)
        active = 1
        while active == 1:
            total = 0
            for j in range(0, width):
                key = digits[j]
                total += factorial[key]
                frequency[key] += 1
            x = total
            while x > 0:
                frequency[x % base] -= 1
                x = x // base
            good = 1
            for r in range(0, base):
                if frequency[r] != 0:
                    good = 0
                frequency[r] = 0
            if total <= limit and good == 1:
                position = size
                while position > 0 and results[position - 1] > total:
                    results[position] = results[position - 1]
                    position -= 1
                results[position] = total
                size += 1
            end = width - 1
            while end >= 0 and digits[end] == base - 1:
                end -= 1
            if end < 0:
                active = 0
            else:
                next = digits[end] + 1
                for k in range(end, width):
                    digits[k] = next
        width += 1
        minimum = minimum * base
    out = ""
    out = f"{out}{size}"
    for i in range(0, size):
        value = results[i]
        out += " "
        out = f"{out}{value}"
    return out`,
  go: `func factorions(base int, limit int) string {
  factorial := make([]int, base)
  factorial[0] = 1
  for d := 1; d < base; d++ {
    factorial[d] = d * factorial[d - 1]
  }
  results := make([]int, 128)
  size := 0
  width := 1
  minimum := 1
  for minimum <= limit && minimum <= width * factorial[base - 1] {
    digits := make([]int, width)
    frequency := make([]int, base)
    active := 1
    for active == 1 {
      total := 0
      for j := 0; j < width; j++ {
        key := digits[j]
        total += factorial[key]
        frequency[key] += 1
      }
      x := total
      for x > 0 {
        frequency[x % base] -= 1
        x = x / base
      }
      good := 1
      for r := 0; r < base; r++ {
        if frequency[r] != 0 {
          good = 0
        }
        frequency[r] = 0
      }
      if total <= limit && good == 1 {
        position := size
        for position > 0 && results[position - 1] > total {
          results[position] = results[position - 1]
          position -= 1
        }
        results[position] = total
        size += 1
      }
      end := width - 1
      for end >= 0 && digits[end] == base - 1 {
        end -= 1
      }
      if end < 0 {
        active = 0
      } else {
        next := digits[end] + 1
        for k := end; k < width; k++ {
          digits[k] = next
        }
      }
    }
    width += 1
    minimum = minimum * base
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, size)
  for i := 0; i < size; i++ {
    value := results[i]
    out += " "
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn factorions(base: i64, limit: i64) -> String {
  let mut factorial = vec![0; (base) as usize];
  factorial[(0) as usize] = 1;
  for d in 1..base {
    factorial[(d) as usize] = d * factorial[(d - 1) as usize];
  }
  let mut results = vec![0; (128) as usize];
  let mut size = 0;
  let mut width = 1;
  let mut minimum = 1;
  while minimum <= limit && minimum <= width * factorial[(base - 1) as usize] {
    let mut digits = vec![0; (width) as usize];
    let mut frequency = vec![0; (base) as usize];
    let mut active = 1;
    while active == 1 {
      let mut total = 0;
      for j in 0..width {
        let key = digits[(j) as usize];
        total += factorial[(key) as usize];
        frequency[(key) as usize] += 1;
      }
      let mut x = total;
      while x > 0 {
        frequency[(x % base) as usize] -= 1;
        x = x / base;
      }
      let mut good = 1;
      for r in 0..base {
        if frequency[(r) as usize] != 0 {
          good = 0;
        }
        frequency[(r) as usize] = 0;
      }
      if total <= limit && good == 1 {
        let mut position = size;
        while position > 0 && results[(position - 1) as usize] > total {
          results[(position) as usize] = results[(position - 1) as usize];
          position -= 1;
        }
        results[(position) as usize] = total;
        size += 1;
      }
      let mut end = width - 1;
      while end >= 0 && digits[(end) as usize] == base - 1 {
        end -= 1;
      }
      if end < 0 {
        active = 0;
      } else {
        let next = digits[(end) as usize] + 1;
        for k in end..width {
          digits[(k) as usize] = next;
        }
      }
    }
    width += 1;
    minimum = minimum * base;
  }
  let mut out = String::new();
  out = format!("{}{}", out, size);
  for i in 0..size {
    let value = results[(i) as usize];
    out.push_str(" ");
    out = format!("{}{}", out, value);
  }
  return out;
}`,
};
export const factorialDigits = [factorion];
