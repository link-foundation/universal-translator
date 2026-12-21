import { withSieve } from './odd-sieve.mjs';

// For each primorial P, low * 10^scale <= P <= high * 10^scale.
// Reduce by integer division, rounding each endpoint outwards. A digit
// count is valid only when both bounds have the same decimal length.
// The largest product before division is below 500000000 * 16000000,
// within the exact integer range of Number. examples/rosetta/primorial.mjs
// checks all 16 rows by multiplying the complete arbitrary-precision integers.
export const primorial = withSieve({
  pageid: 10673,
  revision: 419359,
  name: 'primorial',
  inputs: [[4000, 1000000]],
  expected: [
    '0 1\n1 2\n2 6\n3 30\n4 210\n5 2310\n6 30030\n7 510510\n8 9699690\n9 223092870\n10 10\n100 220\n1000 3393\n10000 45337\n100000 563921\n1000000 6722809',
  ],
  javascript: `function primorial(limit, terms) {
  const block = new Array(32768).fill(0);
  let row = "0 1\\n1 2";
  let low = 2;
  let high = 2;
  let scale = 0;
  let count = 1;
  let sample = 10;
  let start = 3;
  while (count < terms && start < limit * limit) {
    for (let d = 3; d < limit; d += 2) {
      if (marked[Math.trunc(d / 2)] === 0) {
        let v = d * d;
        if (v < start) v = Math.trunc((start + d - 1) / d) * d;
        if (v % 2 === 0) v += d;
        for (let j = Math.trunc((v - start) / 2); j < 32768; j += d) {
          block[j] = start;
        }
      }
    }
    let i = 0;
    while (i < 32768 && count < terms) {
      if (block[i] !== start) {
        const prime = start + i * 2;
        low *= prime;
        high *= prime;
        count++;
        while (high >= 500000000) {
          low = Math.trunc(low / 10);
          high = Math.trunc((high + 9) / 10);
          scale++;
        }
        if (count < 10) row = \`\${row}\\n\${count} \${low}\`;
        if (count === sample) {
          let digits = scale;
          let power = 1;
          while (power <= low) {
            digits++;
            power *= 10;
          }
          if (power <= high) return "ambiguous";
          row = \`\${row}\\n\${count} \${digits}\`;
          sample *= 10;
        }
      }
      i++;
    }
    start += 65536;
  }
  return row;
}`,
  python: `def primorial(limit, terms):
    flags = [0] * 32768
    result = "0 1\\n1 2"
    lower = 2
    upper = 2
    places = 0
    rank = 1
    checkpoint = 10
    base = 3
    while rank < terms and base < limit * limit:
        for factor in range(3, limit, 2):
            if marked[factor // 2] == 0:
                first = (base + factor - 1) // factor
                if first < factor:
                    first = factor
                if first % 2 == 0:
                    first += 1
                offset = (first * factor - base) // 2
                for cell in range(offset, 32768, factor):
                    flags[cell] = base
        for slot in range(32768):
            if flags[slot] != base and rank < terms:
                prime = base + 2 * slot
                lower *= prime
                upper *= prime
                rank += 1
                while upper >= 500000000:
                    places += 1
                    lower = lower // 10
                    upper = (upper + 9) // 10
                if rank <= 9:
                    result = f"{result}\\n{rank} {lower}"
                if rank == checkpoint:
                    digits = places + 1
                    threshold = 10
                    while threshold <= upper:
                        threshold *= 10
                        digits += 1
                    if lower < threshold // 10:
                        return "ambiguous"
                    result = f"{result}\\n{rank} {digits}"
                    checkpoint *= 10
        base += 65536
    return result`,
  go: `func primorial(limit int, terms int) string {
    segment := make([]int, 32768)
    out := "0 1\\n1 2"
    lo := 2
    hi := 2
    exponent := 0
    count := 1
    next := 10
    start := 3
    for start < limit * limit && count < terms {
        for d := 3; d < limit; d += 2 {
            if marked[d / 2] == 0 {
                multiple := d * d
                if multiple < start {
                    multiple = (start + d - 1) / d * d
                    if multiple % 2 == 0 {
                        multiple += d
                    }
                }
                for pos := (multiple - start) / 2; pos < 32768; pos += d {
                    segment[pos] = start
                }
            }
        }
        for i := 0; i < 32768; i++ {
            if segment[i] != start && count < terms {
                factor := start + 2 * i
                lo *= factor
                hi *= factor
                count++
                for hi >= 500000000 {
                    hi = (hi + 9) / 10
                    lo = lo / 10
                    exponent++
                }
                if count < 10 {
                    out = fmt.Sprintf("%v\\n%v %v", out, count, lo)
                }
                if count == next {
                    digits := exponent
                    minval := lo
                    maxval := hi
                    for minval > 0 {
                        minval = minval / 10
                        maxval = maxval / 10
                        digits++
                    }
                    if maxval != 0 {
                        return "ambiguous"
                    }
                    out = fmt.Sprintf("%v\\n%v %v", out, count, digits)
                    next *= 10
                }
            }
        }
        start += 65536
    }
    return out
}`,
  rust: `fn primorial(limit: i64, terms: i64) -> String {
    let mut composite = vec![0; 32768];
    let mut output = String::from("0 1\\n1 2");
    let mut lower = 2;
    let mut upper = 2;
    let mut shift = 0;
    let mut rank = 1;
    let mut goal = 10;
    let mut left = 3;
    while left < limit * limit && rank < terms {
        let mut d = 3;
        while d < limit {
            if marked[(d / 2) as usize] == 0 {
                let mut begin = d * d;
                if begin < left {
                    begin = left + (d - left % d) % d;
                }
                if begin % 2 == 0 {
                    begin += d;
                }
                let mut j = (begin - left) / 2;
                while j < 32768 {
                    composite[j as usize] = left;
                    j += d;
                }
            }
            d += 2;
        }
        let mut i = 0;
        while i < 32768 && rank < terms {
            if composite[i as usize] != left {
                let prime = left + 2 * i;
                lower *= prime;
                upper *= prime;
                rank += 1;
                while upper >= 500000000 {
                    lower = lower / 10;
                    upper = (upper + 9) / 10;
                    shift += 1;
                }
                if rank < 10 {
                    output = format!("{}\\n{} {}", output, rank, lower);
                }
                if rank == goal {
                    let mut digits = shift;
                    let mut power = 1;
                    while power <= lower {
                        power *= 10;
                        digits += 1;
                    }
                    if upper >= power {
                        return String::from("ambiguous");
                    }
                    output = format!("{}\\n{} {}", output, rank, digits);
                    goal *= 10;
                }
            }
            i += 1;
        }
        left += 65536;
    }
    return output;
}`,
});
