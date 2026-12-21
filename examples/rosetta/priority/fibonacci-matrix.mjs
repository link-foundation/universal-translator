// Read the exponent most significant bit first to include 2^64 on all
// runtimes. Store the symmetric matrix [a b; b d] in decimal. Squaring
// gives [a²+b² b(a+d); b(a+d) b²+d²]. For a set bit multiply by [1 1; 1 0].
// Retain a common scale for all three leading windows and compute the
// trailing window again modulo 10^20. The independent Python experiment
// brackets the first 20 digits for every index using directed rounding.
export const fibonacciMatrix = {
  pageid: 12717,
  revision: 420827,
  name: 'fibmatrix',
  inputs: [
    10n,
    100n,
    1000n,
    10000n,
    100000n,
    1000000n,
    10000000n,
    2n ** 16n,
    2n ** 32n,
    2n ** 64n,
  ].map((n) => [Array.from(n.toString(2), Number)]),
  expected: [
    '55',
    '35422484817926191507 54224848179261915075',
    '43466557686937456435 76137795166849228875',
    '33644764876431783266 66073310059947366875',
    '25974069347221724166 49895374653428746875',
    '19532821287077577316 68996526838242546875',
    '11298343782253997603 86998673686380546875',
    '73199214460290552832 97270190955307463227',
    '61999319689381859818 39623735538208076347',
    '11175807536929528424 17529800348089840187',
  ],
  javascript: `function fibmatrix(bits) {
  let out = "";
  let width = 64;
  for (let pass = 0; pass < 2; pass++) {
    const a = new Array(width).fill(0);
    const b = new Array(width).fill(0);
    const d = new Array(width).fill(0);
    a[0] = 1;
    d[0] = 1;
    const span = 2 * width + 1;
    for (let t = 0; t < bits.length; t++) {
      const x = new Array(span).fill(0);
      const y = new Array(span).fill(0);
      const z = new Array(span).fill(0);
      for (let i = 0; i < width; i++) {
        for (let j = 0; j < width; j++) {
          const k = i + j;
          const cross = b[i] * b[j];
          x[k] += a[i] * a[j] + cross;
          y[k] += b[i] * (a[j] + d[j]);
          z[k] += d[i] * d[j] + cross;
        }
      }
      if (bits[t] === 1) {
        for (let h = 0; h < span; h++) {
          x[h] += y[h];
          z[h] = y[h];
          y[h] = x[h] - z[h];
        }
      }
      for (let p = 0; p < span - 1; p++) {
        x[p+1] += Math.floor(x[p] / 10);
        y[p+1] += Math.floor(y[p] / 10);
        z[p+1] += Math.floor(z[p] / 10);
        x[p] %= 10;
        y[p] %= 10;
        z[p] %= 10;
      }
      let shift = 0;
      if (pass === 0) {
        shift = span - width;
        while (shift > 0 && x[shift + width - 1] === 0) shift--;
      }
      for (let u = 0; u < width; u++) {
        a[u] = x[shift+u];
        b[u] = y[shift+u];
        d[u] = z[shift+u];
      }
    }
    let pos = width - 1;
    if (pass === 0) {
      while (pos > 0 && b[pos] === 0) pos--;
    } else {
      out += " ";
    }
    const last = pos;
    let count = 0;
    while (count < 20 && pos >= 0) {
      const digit = b[pos];
      out = \`\${out}\${digit}\`;
      count++;
      pos--;
    }
    if (last < 20) return out;
    width = 20;
  }
  return out;
}`,
  python: `def fibmatrix(bits):
    text = ""
    for window in range(2):
        digits = 20
        if window == 0:
            digits = 60
        m = [0] * (3 * digits)
        m[0] = 1
        m[2 * digits] = 1
        stride = 2 * digits + 2
        for bitpos in range(len(bits)):
            work = [0] * (stride * 3)
            for i in range(digits):
                a = m[i]
                b = m[digits + i]
                d = m[2 * digits + i]
                for j in range(digits):
                    at = i + j
                    aa = m[j]
                    bb = m[digits + j]
                    dd = m[2 * digits + j]
                    left = a * aa + b * bb
                    off = (a + d) * bb
                    if bits[bitpos] == 0:
                        work[at] += left
                        work[at + stride] += off
                        work[at + 2 * stride] += d * dd + b * bb
                    else:
                        work[at] += left + off
                        work[at + stride] += left
                        work[at + 2 * stride] += off
            for k in range(3 * stride - 1):
                work[k + 1] += work[k] // 10
                work[k] %= 10
            cut = 0
            if window == 0:
                for h in range(digits, stride):
                    if work[h] > 0:
                        cut = h + 1 - digits
            for row in range(3):
                for col in range(digits):
                    m[row * digits + col] = work[row * stride + cut + col]
        end = 2 * digits - 1
        if window == 0:
            while end > digits and m[end] == 0:
                end -= 1
        else:
            text += " "
        for place in range(20):
            if end - place >= digits:
                value = m[end - place]
                text = f"{text}{value}"
        if end - digits < 20:
            return text
    return text`,
  go: `func fibmatrix(bits []int) string {
  answer := ""
  size := 64
  for side := 0; side < 2; side++ {
    a := make([]int, size)
    b := make([]int, size)
    d := make([]int, size)
    a[0] = 1
    d[0] = 1
    span := size * 2 + 1
    for bit := 0; bit < len(bits); bit++ {
      u := make([]int, span)
      v := make([]int, span)
      w := make([]int, span)
      for i := 0; i < size; i++ {
        for j := 0; j < size; j++ {
          index := i+j
          u[index] += a[i]*a[j] + b[i]*b[j]
          v[index] += a[i]*b[j] + b[i]*d[j]
          w[index] += b[i]*b[j] + d[i]*d[j]
        }
      }
      for k := 0; k < span - 1; k++ {
        u[k+1] += u[k]/10
        v[k+1] += v[k]/10
        w[k+1] += w[k]/10
        u[k] %= 10
        v[k] %= 10
        w[k] %= 10
      }
      if bits[bit] > 0 {
        carry := 0
        for p := 0; p < span; p++ {
          value := u[p] + v[p] + carry
          w[p] = v[p]
          v[p] = u[p]
          u[p] = value % 10
          carry = value / 10
        }
      }
      start := 0
      if side == 0 {
        start = span - size
        for start > 0 && u[size+start-1] == 0 { start-- }
      }
      for pos := 0; pos < size; pos++ {
        a[pos] = u[pos+start]
        b[pos] = v[pos+start]
        d[pos] = w[pos+start]
      }
    }
    last := size - 1
    if side == 1 {
      answer += " "
    } else {
      for last > 0 && b[last] == 0 { last-- }
    }
    for n := 0; n < 20; n++ {
      if last >= n { answer += fmt.Sprint(b[last-n]) }
    }
    if last < 20 { return answer }
    size = 20
  }
  return answer
}`,
  rust: `fn fibmatrix(bits: Vec<i64>) -> String {
  let mut result = String::new();
  for part in 0..2 {
    let mut width = 64;
    if part == 1 { width = 20; }
    let mut a = vec![0; width as usize];
    let mut b = vec![0; width as usize];
    let mut d = vec![0; width as usize];
    a[0] = 1;
    d[0] = 1;
    let length = width * 2 + 1;
    for step in 0..bits.len() as i64 {
      let mut x = vec![0; length as usize];
      let mut y = vec![0; length as usize];
      let mut z = vec![0; length as usize];
      for i in 0..width {
        let diag = a[i as usize] + d[i as usize];
        for j in 0..width {
          let addr = i + j;
          let common = b[i as usize] * b[j as usize];
          x[addr as usize] += a[i as usize] * a[j as usize] + common;
          y[addr as usize] += diag * b[j as usize];
          z[addr as usize] += d[i as usize] * d[j as usize] + common;
        }
      }
      if bits[step as usize] != 0 {
        for h in 0..length {
          let tmp = x[h as usize];
          z[h as usize] = y[h as usize];
          x[h as usize] += y[h as usize];
          y[h as usize] = tmp;
        }
      }
      let mut skip = 0;
      for k in 0..length - 1 {
        let ax = x[k as usize];
        let by = y[k as usize];
        let dz = z[k as usize];
        x[(k+1) as usize] += ax / 10;
        y[(k+1) as usize] += by / 10;
        z[(k+1) as usize] += dz / 10;
        x[k as usize] = ax % 10;
        y[k as usize] = by % 10;
        z[k as usize] = dz % 10;
      }
      if part == 0 {
        for p in width..length {
          if x[p as usize] != 0 { skip = p - width + 1; }
        }
      }
      for r in 0..width {
        a[r as usize] = x[(r+skip) as usize];
        b[r as usize] = y[(r+skip) as usize];
        d[r as usize] = z[(r+skip) as usize];
      }
    }
    let mut highest = width - 1;
    if part == 1 {
      result.push_str(" ");
    } else {
      while highest > 0 && b[highest as usize] == 0 { highest -= 1; }
    }
    let mut place = highest;
    while place >= 0 && place > highest - 20 {
      let digit = b[place as usize];
      result = format!("{}{}",result,digit);
      place -= 1;
    }
    if highest < 20 { return result; }
  }
  result
}`,
};
