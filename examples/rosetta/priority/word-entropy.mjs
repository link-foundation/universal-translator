// Both symbol counts are additive under concatenation. Compute log2
// by repeated squaring in fixed point with 25 fractional bits, keeping
// products below 2^53. Each row gives rank, length and bits per symbol.
// Verify using Binet's formula for lengths and floating-point entropy.
function table([limit]) {
  const fib = (n) => Math.round(((1 + Math.sqrt(5)) / 2) ** n / Math.sqrt(5));
  return Array.from({ length: limit }, (_, index) => {
    const rank = index + 1,
      size = fib(rank);
    const zeros = fib(rank - 1);
    const bits = [zeros, size - zeros].reduce(
      (sum, n) => (n ? sum - (n / size) * Math.log2(n / size) : sum),
      0
    );
    return [rank, size, bits.toFixed(4)].join(' ');
  }).join('\n');
}
const inputs = [[1], [6], [37]];
const entropy = {
  pageid: 9653,
  revision: 417305,
  inputs,
  expected: inputs.map(table),
  name: `entropy`,
  javascript: `function entropy(limit) {
  let out = "";
  let zeros = 0;
  let ones = 1;
  const unit = 33554432;
  for (let rank = 1; rank < limit + 1; rank++) {
    const size = zeros + ones;
    let total = 0;
    for (let bit = 0; bit < 2; bit++) {
      let freq = zeros;
      if (bit === 1) {
        freq = ones;
      }
      if (freq > 0) {
        let ratio = Math.floor(size * unit / freq);
        let bits = 0;
        while (ratio >= 2 * unit) {
          ratio = Math.floor(ratio / 2);
          bits += unit;
        }
        let weight = Math.floor(unit / 2);
        while (weight > 0) {
          ratio = Math.floor(ratio * ratio / unit);
          if (ratio >= 2 * unit) {
            ratio = Math.floor(ratio / 2);
            bits += weight;
          }
          weight = Math.floor(weight / 2);
        }
        total += freq * bits;
      }
    }
    const mean = Math.floor(total / size);
    const result = Math.floor((mean * 10000 + 16777216) / unit);
    if (rank > 1) {
      out += "\\n";
    }
    out = \`\${out}\${rank}\`;
    out += " ";
    out = \`\${out}\${size}\`;
    out += " ";
    const whole = Math.floor(result / 10000);
    out = \`\${out}\${whole}\`;
    out += ".";
    let step = 1000;
    while (step > 0) {
      const digit = Math.floor(result / step) % 10;
      out = \`\${out}\${digit}\`;
      step = Math.floor(step / 10);
    }
    ones = zeros;
    zeros = size;
  }
  return out;
}`,
  python: `def entropy(limit):
    out = ""
    zeros = 0
    ones = 1
    unit = 33554432
    for rank in range(1, limit + 1):
        size = zeros + ones
        total = 0
        for bit in range(0, 2):
            freq = zeros
            if bit == 1:
                freq = ones
            if freq > 0:
                ratio = size * unit // freq
                bits = 0
                while ratio >= 2 * unit:
                    ratio = ratio // 2
                    bits += unit
                weight = unit // 2
                while weight > 0:
                    ratio = ratio * ratio // unit
                    if ratio >= 2 * unit:
                        ratio = ratio // 2
                        bits += weight
                    weight = weight // 2
                total += freq * bits
        mean = total // size
        result = (mean * 10000 + 16777216) // unit
        if rank > 1:
            out += "\\n"
        out = f"{out}{rank}"
        out += " "
        out = f"{out}{size}"
        out += " "
        whole = result // 10000
        out = f"{out}{whole}"
        out += "."
        step = 1000
        while step > 0:
            digit = result // step % 10
            out = f"{out}{digit}"
            step = step // 10
        ones = zeros
        zeros = size
    return out`,
  go: `func entropy(limit int) string {
  out := ""
  zeros := 0
  ones := 1
  unit := 33554432
  for rank := 1; rank < limit + 1; rank++ {
    size := zeros + ones
    total := 0
    for bit := 0; bit < 2; bit++ {
      freq := zeros
      if bit == 1 {
        freq = ones
      }
      if freq > 0 {
        ratio := size * unit / freq
        bits := 0
        for ratio >= 2 * unit {
          ratio = ratio / 2
          bits += unit
        }
        weight := unit / 2
        for weight > 0 {
          ratio = ratio * ratio / unit
          if ratio >= 2 * unit {
            ratio = ratio / 2
            bits += weight
          }
          weight = weight / 2
        }
        total += freq * bits
      }
    }
    mean := total / size
    result := (mean * 10000 + 16777216) / unit
    if rank > 1 {
      out += "\\n"
    }
    out = fmt.Sprintf("%v%v", out, rank)
    out += " "
    out = fmt.Sprintf("%v%v", out, size)
    out += " "
    whole := result / 10000
    out = fmt.Sprintf("%v%v", out, whole)
    out += "."
    step := 1000
    for step > 0 {
      digit := result / step % 10
      out = fmt.Sprintf("%v%v", out, digit)
      step = step / 10
    }
    ones = zeros
    zeros = size
  }
  return out
}`,
  rust: `fn entropy(limit: i64) -> String {
  let mut out = String::new();
  let mut zeros = 0;
  let mut ones = 1;
  let unit: i64 = 33554432;
  for rank in 1..limit + 1 {
    let size = zeros + ones;
    let mut total = 0;
    for bit in 0..2 {
      let mut freq = zeros;
      if bit == 1 {
        freq = ones;
      }
      if freq > 0 {
        let mut ratio = size * unit / freq;
        let mut bits = 0;
        while ratio >= 2 * unit {
          ratio = ratio / 2;
          bits += unit;
        }
        let mut weight = unit / 2;
        while weight > 0 {
          ratio = ratio * ratio / unit;
          if ratio >= 2 * unit {
            ratio = ratio / 2;
            bits += weight;
          }
          weight = weight / 2;
        }
        total += freq * bits;
      }
    }
    let mean = total / size;
    let result = (mean * 10000 + 16777216) / unit;
    if rank > 1 {
      out.push_str("\\n");
    }
    out = format!("{}{}", out, rank);
    out.push_str(" ");
    out = format!("{}{}", out, size);
    out.push_str(" ");
    let whole = result / 10000;
    out = format!("{}{}", out, whole);
    out.push_str(".");
    let mut step = 1000;
    while step > 0 {
      let digit = result / step % 10;
      out = format!("{}{}", out, digit);
      step = step / 10;
    }
    ones = zeros;
    zeros = size;
  }
  return out;
}`,
};
export const wordEntropy = [entropy];
