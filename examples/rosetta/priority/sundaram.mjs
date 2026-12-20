// For every 1 <= i <= j remove i+j+2ij, starting at 2i(i+1)
// and advancing by 2i+1. Include composite strides. The block start
// doubles as a stamp so the same 32768 cells can be used throughout.
export const sundaram = {
  pageid: 13786,
  revision: 418352,
  name: 'sundaram',
  inputs: [
    [1, 1],
    [10, 3],
    [1000000, 100],
  ],
  // The independent Eratosthenes check lives in examples/rosetta/sundaram.mjs.
  expected: [
    '3',
    '3 5 7 31',
    '3 5 7 11 13 17 19 23 29 31 37 41 43 47 53 59 61 67 71 73 79 83 89 97 101 103 107 109 113 127 131 137 139 149 151 157 163 167 173 179 181 191 193 197 199 211 223 227 229 233 239 241 251 257 263 269 271 277 281 283 293 307 311 313 317 331 337 347 349 353 359 367 373 379 383 389 397 401 409 419 421 431 433 439 443 449 457 461 463 467 479 487 491 499 503 509 521 523 541 547 15485867',
  ],
  javascript: `function sundaram(limit, prefix) {
  const block = new Array(32768).fill(0);
  let result = "";
  let start = 1;
  let rank = 0;
  while (rank < limit) {
    let i = 1;
    while (2 * i * (i + 1) < start + 32768) {
      const stride = 2 * i + 1;
      let first = 2 * i * (i + 1);
      if (first < start) first += Math.trunc((start - first + stride - 1) / stride) * stride;
      for (let k = first - start; k < 32768; k += stride) {
        block[k] = start;
      }
      i++;
    }
    for (let j = 0; j < 32768; j++) {
      if (block[j] !== start) {
        rank++;
        if (rank <= prefix || rank === limit) {
          if (result !== "") result += " ";
          result = \`\${result}\${2 * (start + j) + 1}\`;
        }
        if (rank === limit) return result;
      }
    }
    start += 32768;
  }
  return result;
}`,
  python: `def sundaram(limit, prefix):
    marks = [0] * 32768
    low = 1
    count = 0
    text = ""
    while count < limit:
        i = 1
        while 2 * i * (i + 1) < low + 32768:
            step = 2 * i + 1
            j = (low + i) // step
            if j < i:
                j = i
            offset = i + step * j - low
            for pos in range(offset, 32768, step):
                marks[pos] = low
            i += 1
        for cell in range(32768):
            if marks[cell] != low:
                count += 1
                if count <= prefix or count == limit:
                    value = 2 * low + 1 + cell * 2
                    if text != "":
                        text += " "
                    text = f"{text}{value}"
                if count == limit:
                    return text
        low += 32768
    return text`,
  go: `func sundaram(limit int, prefix int) string {
    crossed := make([]int, 32768)
    seen := 0
    start := 1
    row := ""
    for seen < limit {
        stride := 3
        for stride * stride < 2 * (start + 32768) + 1 {
            first := (stride * stride - 1) / 2
            if first < start {
                first = start + stride - 1 - (start - first - 1) % stride
            }
            for k := first; k < start + 32768; k += stride {
                crossed[k - start] = start
            }
            stride += 2
        }
        for i := 0; i < 32768; i++ {
            if crossed[i] != start {
                seen++
                if seen <= prefix || seen == limit {
                    if row != "" {
                        row += " "
                    }
                    row = fmt.Sprintf("%v%v", row, 2 * (start + i) + 1)
                }
                if seen == limit {
                    return row
                }
            }
        }
        start += 32768
    }
    return row
}`,
  rust: `fn sundaram(limit: i64, prefix: i64) -> String {
    let mut stamps = vec![0; 32768];
    let mut row = String::new();
    let mut base = 1;
    let mut count = 0;
    while count < limit {
        let mut i = 1;
        let mut first = 4;
        while first < base + 32768 {
            let step = i * 2 + 1;
            let mut k = first;
            if k < base {
                k += (base - k + 2 * i) / step * step;
            }
            while k < base + 32768 {
                stamps[(k - base) as usize] = base;
                k += step;
            }
            i += 1;
            first += 4 * i;
        }
        for slot in 0..32768 {
            if stamps[slot as usize] != base {
                count += 1;
                if count <= prefix || count == limit {
                    let prime = 2 * (base + slot) + 1;
                    if row != "" {
                        row.push_str(" ");
                    }
                    row = format!("{}{}", row, prime);
                }
                if count == limit {
                    return row;
                }
            }
        }
        base += 32768;
    }
    return row;
}`,
};
