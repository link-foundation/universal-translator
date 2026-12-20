// Compare an ordered merge with the closure of {1} under
// multiplication by all factorials strictly below the limit.
function closure([limit, count]) {
  const terms = new Set([1]);
  for (const x of terms) {
    for (let f = 2, i = 3; x * f < limit; f *= i++) {
      terms.add(x * f);
    }
  }
  if (terms.size >= 4096 || terms.size < count) {
    throw Error('Invalid merge capacity');
  }
  const sorted = [...terms].sort((a, b) => a - b);
  return count ? sorted.slice(0, count).join(' ') : String(sorted.at(-1));
}
const cases = [
  [1000, 0],
  [100000000, 50],
  [100000000, 0],
];
const jordan = {
  pageid: 18693,
  revision: 419236,
  inputs: cases,
  expected: cases.map(closure),
  name: `products`,
  javascript: `function products(limit, count) {
  const values = new Array(4096).fill(0);
  const indices = new Array(16).fill(0);
  const factors = new Array(16).fill(0);
  let length = 0;
  let f = 2;
  let digit = 3;
  while (f < limit) {
    factors[length] = f;
    length += 1;
    f = f * digit;
    digit += 1;
  }
  values[0] = 1;
  let size = 1;
  let value = 1;
  let out = "";
  let active = 1;
  while (active === 1) {
    if (count > 0) {
      if (size > 1) {
        out += " ";
      }
      out = \`\${out}\${value}\`;
    }
    let next = limit;
    for (let i = 0; i < length; i++) {
      const factor = factors[i];
      const cutoff = Math.floor(value / factor);
      let j = indices[i];
      while (values[j] <= cutoff) {
        j += 1;
      }
      indices[i] = j;
      if (values[j] <= Math.floor(limit / factor)) {
        const candidate = values[j] * factor;
        if (candidate < next) {
          next = candidate;
        }
      }
    }
    if (next >= limit || count === size) {
      active = 0;
    } else {
      value = next;
      values[size] = value;
      size += 1;
    }
  }
  if (count === 0) {
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def products(limit, count):
    values = [0] * (4096)
    indices = [0] * (16)
    factors = [0] * (16)
    length = 0
    f = 2
    digit = 3
    while f < limit:
        factors[length] = f
        length += 1
        f = f * digit
        digit += 1
    values[0] = 1
    size = 1
    value = 1
    out = ""
    active = 1
    while active == 1:
        if count > 0:
            if size > 1:
                out += " "
            out = f"{out}{value}"
        next = limit
        for i in range(0, length):
            factor = factors[i]
            cutoff = value // factor
            j = indices[i]
            while values[j] <= cutoff:
                j += 1
            indices[i] = j
            if values[j] <= limit // factor:
                candidate = values[j] * factor
                if candidate < next:
                    next = candidate
        if next >= limit or count == size:
            active = 0
        else:
            value = next
            values[size] = value
            size += 1
    if count == 0:
        out = f"{out}{value}"
    return out`,
  go: `func products(limit int, count int) string {
  values := make([]int, 4096)
  indices := make([]int, 16)
  factors := make([]int, 16)
  length := 0
  f := 2
  digit := 3
  for f < limit {
    factors[length] = f
    length += 1
    f = f * digit
    digit += 1
  }
  values[0] = 1
  size := 1
  value := 1
  out := ""
  active := 1
  for active == 1 {
    if count > 0 {
      if size > 1 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, value)
    }
    next := limit
    for i := 0; i < length; i++ {
      factor := factors[i]
      cutoff := value / factor
      j := indices[i]
      for values[j] <= cutoff {
        j += 1
      }
      indices[i] = j
      if values[j] <= limit / factor {
        candidate := values[j] * factor
        if candidate < next {
          next = candidate
        }
      }
    }
    if next >= limit || count == size {
      active = 0
    } else {
      value = next
      values[size] = value
      size += 1
    }
  }
  if count == 0 {
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn products(limit: i64, count: i64) -> String {
  let mut values = vec![0; (4096) as usize];
  let mut indices = vec![0; (16) as usize];
  let mut factors = vec![0; (16) as usize];
  let mut length = 0;
  let mut f = 2;
  let mut digit = 3;
  while f < limit {
    factors[(length) as usize] = f;
    length += 1;
    f = f * digit;
    digit += 1;
  }
  values[(0) as usize] = 1;
  let mut size = 1;
  let mut value = 1;
  let mut out = String::new();
  let mut active = 1;
  while active == 1 {
    if count > 0 {
      if size > 1 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, value);
    }
    let mut next = limit;
    for i in 0..length {
      let factor = factors[(i) as usize];
      let cutoff = value / factor;
      let mut j = indices[(i) as usize];
      while values[(j) as usize] <= cutoff {
        j += 1;
      }
      indices[(i) as usize] = j;
      if values[(j) as usize] <= limit / factor {
        let candidate = values[(j) as usize] * factor;
        if candidate < next {
          next = candidate;
        }
      }
    }
    if next >= limit || count == size {
      active = 0;
    } else {
      value = next;
      values[(size) as usize] = value;
      size += 1;
    }
  }
  if count == 0 {
    out = format!("{}{}", out, value);
  }
  return out;
}`,
};
export const factorialProducts = [jordan];
