// Enumerate products by unique prime exponent vectors. Increase the
// bound until the requested order statistic is inside the sorted list.
const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29];
const small = primes.slice();
for (let n = 30; n <= 521; n++) {
  if (primes.every((p) => n % p !== 0)) {
    primes.push(n);
  }
}
const inputs = [
  ...small.map((p) => [p, 1, 25]),
  ...small.slice(1).map((p) => [p, 3000, 3]),
  ...primes.filter((p) => p >= 503).map((p) => [p, 30000, 20]),
];
function expected([n, start, count]) {
  const factors = primes.filter((p) => p <= n).map((p) => BigInt(p));
  for (let limit = n >= 503 ? 65536n : 100n; ; limit *= 100n) {
    const values = [];
    function visit(i, value) {
      if (i === factors.length || value * factors[i] > limit) {
        values.push(value);
        return;
      }
      for (let k = value; k <= limit; k *= factors[i]) {
        visit(i + 1, k);
      }
    }
    visit(0, 1n);
    if (values.length >= start + count - 1) {
      values.sort((a, b) => (a < b ? -1 : Number(a > b)));
      const result = values.slice(start - 1, start - 1 + count);
      if (n >= 503 && result.at(-1) > 65536n) {
        throw new Error('Smooth sieve too short');
      }
      if (result.at(-1) * BigInt(n) >= 10n ** 36n) {
        throw new Error('Smooth stream exceeds limb capacity');
      }
      return result.join(' ');
    }
  }
}
// Merge one sorted multiplication stream per prime using four base-10^9
// limbs. Advance all tied streams to emit each smooth number once.
// The optional 503..521 ranges fit within 65536 (checked by the oracle).
// Here a forward sieve extends the smooth set by all powers of each
// unmarked prime, with bases visited in increasing order.
const task = {
  pageid: 12513,
  revision: 418669,
  inputs,
  expected: inputs.map(expected),
  name: `smooth`,
  javascript: `function smooth(n, start, count) {
  let out = "";
  if (n >= 503) {
    const marked = new Array(65537).fill(0);
    marked[1] = 1;
    for (let p = 2; p < n + 1; p++) {
      if (marked[p] === 0) {
        let j = 1;
        while (j * p <= 65536) {
          if (marked[j] === 1) {
            marked[j * p] = 1;
          }
          j += 1;
        }
      }
    }
    let seen = 0;
    let v = 1;
    while (seen < start + count - 1) {
      if (marked[v] === 1) {
        seen += 1;
        if (seen > start) {
          out += " ";
        }
        if (seen >= start) {
          out = \`\${out}\${v}\`;
        }
      }
      v += 1;
    }
    return out;
  }
  const primes = new Array(n).fill(0);
  const pointers = new Array(n).fill(0);
  const heads = new Array(n * 4).fill(0);
  const length = start + count - 1;
  const values = new Array(length * 4).fill(0);
  values[0] = 1;
  let total = 0;
  for (let p = 2; p < n + 1; p++) {
    let d = 2;
    while (d * d <= p && p % d !== 0) {
      d += 1;
    }
    if (d * d > p) {
      primes[total] = p;
      heads[total * 4] = p;
      total += 1;
    }
  }
  for (let i = 0; i < length; i++) {
    const base = i * 4;
    if (i > 0) {
      let best = 0;
      for (let j = 1; j < total; j++) {
        const index = j * 4;
        let high = 3;
        while (high > 0 && heads[index + high] === heads[best + high]) {
          high -= 1;
        }
        if (heads[index + high] < heads[best + high]) {
          best = index;
        }
      }
      for (let k = 0; k < 4; k++) {
        values[base + k] = heads[best + k];
      }
      for (let j = 0; j < total; j++) {
        const index = j * 4;
        let same = 0;
        while (same < 4 && heads[index + same] === values[base + same]) {
          same += 1;
        }
        if (same === 4) {
          pointers[j] += 1;
          const offset = pointers[j] * 4;
          let carry = 0;
          for (let k = 0; k < 4; k++) {
            const product = values[offset + k] * primes[j] + carry;
            heads[index + k] = product % 1000000000;
            carry = Math.floor(product / 1000000000);
          }
        }
      }
    }
    if (i + 1 >= start) {
      if (i + 1 > start) {
        out += " ";
      }
      let limb = 3;
      while (limb > 0 && values[base + limb] === 0) {
        limb -= 1;
      }
      out = \`\${out}\${values[base + limb]}\`;
      while (limb > 0) {
        limb -= 1;
        let scale = 100000000;
        while (scale > 0) {
          const digit = Math.floor(values[base + limb] / scale) % 10;
          out = \`\${out}\${digit}\`;
          scale = Math.floor(scale / 10);
        }
      }
    }
  }
  return out;
}`,
  python: `def smooth(n, start, count):
    out = ""
    if n >= 503:
        marked = [0] * (65537)
        marked[1] = 1
        for p in range(2, n + 1):
            if marked[p] == 0:
                j = 1
                while j * p <= 65536:
                    if marked[j] == 1:
                        marked[j * p] = 1
                    j += 1
        seen = 0
        v = 1
        while seen < start + count - 1:
            if marked[v] == 1:
                seen += 1
                if seen > start:
                    out += " "
                if seen >= start:
                    out = f"{out}{v}"
            v += 1
        return out
    primes = [0] * (n)
    pointers = [0] * (n)
    heads = [0] * (n * 4)
    length = start + count - 1
    values = [0] * (length * 4)
    values[0] = 1
    total = 0
    for p in range(2, n + 1):
        d = 2
        while d * d <= p and p % d != 0:
            d += 1
        if d * d > p:
            primes[total] = p
            heads[total * 4] = p
            total += 1
    for i in range(0, length):
        base = i * 4
        if i > 0:
            best = 0
            for j in range(1, total):
                index = j * 4
                high = 3
                while high > 0 and heads[index + high] == heads[best + high]:
                    high -= 1
                if heads[index + high] < heads[best + high]:
                    best = index
            for k in range(0, 4):
                values[base + k] = heads[best + k]
            for j in range(0, total):
                index = j * 4
                same = 0
                while same < 4 and heads[index + same] == values[base + same]:
                    same += 1
                if same == 4:
                    pointers[j] += 1
                    offset = pointers[j] * 4
                    carry = 0
                    for k in range(0, 4):
                        product = values[offset + k] * primes[j] + carry
                        heads[index + k] = product % 1000000000
                        carry = product // 1000000000
        if i + 1 >= start:
            if i + 1 > start:
                out += " "
            limb = 3
            while limb > 0 and values[base + limb] == 0:
                limb -= 1
            out = f"{out}{values[base + limb]}"
            while limb > 0:
                limb -= 1
                scale = 100000000
                while scale > 0:
                    digit = values[base + limb] // scale % 10
                    out = f"{out}{digit}"
                    scale = scale // 10
    return out`,
  go: `func smooth(n int, start int, count int) string {
  out := ""
  if n >= 503 {
    marked := make([]int, 65537)
    marked[1] = 1
    for p := 2; p < n + 1; p++ {
      if marked[p] == 0 {
        j := 1
        for j * p <= 65536 {
          if marked[j] == 1 {
            marked[j * p] = 1
          }
          j += 1
        }
      }
    }
    seen := 0
    v := 1
    for seen < start + count - 1 {
      if marked[v] == 1 {
        seen += 1
        if seen > start {
          out += " "
        }
        if seen >= start {
          out = fmt.Sprintf("%v%v", out, v)
        }
      }
      v += 1
    }
    return out
  }
  primes := make([]int, n)
  pointers := make([]int, n)
  heads := make([]int, n * 4)
  length := start + count - 1
  values := make([]int, length * 4)
  values[0] = 1
  total := 0
  for p := 2; p < n + 1; p++ {
    d := 2
    for d * d <= p && p % d != 0 {
      d += 1
    }
    if d * d > p {
      primes[total] = p
      heads[total * 4] = p
      total += 1
    }
  }
  for i := 0; i < length; i++ {
    base := i * 4
    if i > 0 {
      best := 0
      for j := 1; j < total; j++ {
        index := j * 4
        high := 3
        for high > 0 && heads[index + high] == heads[best + high] {
          high -= 1
        }
        if heads[index + high] < heads[best + high] {
          best = index
        }
      }
      for k := 0; k < 4; k++ {
        values[base + k] = heads[best + k]
      }
      for j := 0; j < total; j++ {
        index := j * 4
        same := 0
        for same < 4 && heads[index + same] == values[base + same] {
          same += 1
        }
        if same == 4 {
          pointers[j] += 1
          offset := pointers[j] * 4
          carry := 0
          for k := 0; k < 4; k++ {
            product := values[offset + k] * primes[j] + carry
            heads[index + k] = product % 1000000000
            carry = product / 1000000000
          }
        }
      }
    }
    if i + 1 >= start {
      if i + 1 > start {
        out += " "
      }
      limb := 3
      for limb > 0 && values[base + limb] == 0 {
        limb -= 1
      }
      out = fmt.Sprintf("%v%v", out, values[base + limb])
      for limb > 0 {
        limb -= 1
        scale := 100000000
        for scale > 0 {
          digit := values[base + limb] / scale % 10
          out = fmt.Sprintf("%v%v", out, digit)
          scale = scale / 10
        }
      }
    }
  }
  return out
}`,
  rust: `fn smooth(n: i64, start: i64, count: i64) -> String {
  let mut out = String::new();
  if n >= 503 {
    let mut marked = vec![0; (65537) as usize];
    marked[(1) as usize] = 1;
    for p in 2..n + 1 {
      if marked[(p) as usize] == 0 {
        let mut j = 1;
        while j * p <= 65536 {
          if marked[(j) as usize] == 1 {
            marked[(j * p) as usize] = 1;
          }
          j += 1;
        }
      }
    }
    let mut seen = 0;
    let mut v = 1;
    while seen < start + count - 1 {
      if marked[(v) as usize] == 1 {
        seen += 1;
        if seen > start {
          out.push_str(" ");
        }
        if seen >= start {
          out = format!("{}{}", out, v);
        }
      }
      v += 1;
    }
    return out;
  }
  let mut primes = vec![0; (n) as usize];
  let mut pointers = vec![0; (n) as usize];
  let mut heads = vec![0; (n * 4) as usize];
  let length = start + count - 1;
  let mut values = vec![0; (length * 4) as usize];
  values[(0) as usize] = 1;
  let mut total = 0;
  for p in 2..n + 1 {
    let mut d = 2;
    while d * d <= p && p % d != 0 {
      d += 1;
    }
    if d * d > p {
      primes[(total) as usize] = p;
      heads[(total * 4) as usize] = p;
      total += 1;
    }
  }
  for i in 0..length {
    let base = i * 4;
    if i > 0 {
      let mut best = 0;
      for j in 1..total {
        let index = j * 4;
        let mut high = 3;
        while high > 0 && heads[(index + high) as usize] == heads[(best + high) as usize] {
          high -= 1;
        }
        if heads[(index + high) as usize] < heads[(best + high) as usize] {
          best = index;
        }
      }
      for k in 0..4 {
        values[(base + k) as usize] = heads[(best + k) as usize];
      }
      for j in 0..total {
        let index = j * 4;
        let mut same = 0;
        while same < 4 && heads[(index + same) as usize] == values[(base + same) as usize] {
          same += 1;
        }
        if same == 4 {
          pointers[(j) as usize] += 1;
          let offset = pointers[(j) as usize] * 4;
          let mut carry = 0;
          for k in 0..4 {
            let product = values[(offset + k) as usize] * primes[(j) as usize] + carry;
            heads[(index + k) as usize] = product % 1000000000;
            carry = product / 1000000000;
          }
        }
      }
    }
    if i + 1 >= start {
      if i + 1 > start {
        out.push_str(" ");
      }
      let mut limb = 3;
      while limb > 0 && values[(base + limb) as usize] == 0 {
        limb -= 1;
      }
      out = format!("{}{}", out, values[(base + limb) as usize]);
      while limb > 0 {
        limb -= 1;
        let mut scale = 100000000;
        while scale > 0 {
          let digit = values[(base + limb) as usize] / scale % 10;
          out = format!("{}{}", out, digit);
          scale = scale / 10;
        }
      }
    }
  }
  return out;
}`,
};
export const smoothStreams = [task];
