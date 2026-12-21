// A block holds the least odd prime factor of each odd composite.
// For p = 2i + 1, factor i + 1 after removing powers of two. An odd
// factor q > 3 raises the category to at least 1 + category(q).
// Store primes as negative categories and composites as positive
// factors. No lookup can exceed half the limit. Each dependency more
// than halves the previous prime, so 32 counters suffice at this bound.
// Regenerate the independent result with
// node experiments/issue-57-session/prime-categories.mjs.
export const primeCategories = {
  pageid: 14225,
  revision: 417273,
  name: 'categories',
  inputs: [[15500000, 1000000]],
  expected: [
    '2 1 3 1 5 1 7 1 11 1 13 2 17 1 19 2 23 1 29 2 31 1 37 3 41 2 43 2 47 1 53 1 59 2 61 2 67 2 71 1 73 4 79 2 83 2 89 2 97 2 101 2 103 3 107 1 109 2 113 3 127 1 131 2 137 2 139 2 149 2 151 3 157 3 163 3 167 2 173 3 179 2 181 3 191 1 193 3 197 2 199 2 211 2 223 2 227 3 229 2 233 3 239 2 241 2 251 2 257 3 263 2 269 2 271 2 277 3 281 2 283 2 293 2 307 2 311 3 313 4 317 2 331 3 337 3 347 3 349 2 353 3 359 2 367 2 373 2 379 3 383 1 389 3 397 3 401 3 409 3 419 2 421 3 431 1 433 2 439 2 443 4 449 2 457 3 461 2 463 3 467 3 479 2 487 3 491 3 499 2 503 2 509 2 521 3 523 3 541 3 547 3 557 2 563 2 569 3 571 3 577 2 587 2 593 2 599 2 601 3 607 3 613 3 617 4 619 2 631 3 641 2 643 2 647 1 653 3 659 2 661 4 673 4 677 4 683 3 691 4 701 3 709 2 719 2 727 3 733 3 739 4 743 2 751 2 757 4 761 2 769 2 773 3 787 3 797 3 809 2 811 3 821 3 823 4 827 2 829 3 839 2 853 3 857 3 859 3 863 1 877 3 881 2 883 3 887 4 907 4 911 3 919 2 929 2 937 3 941 4 947 3 953 2 967 2 971 1 977 4 983 3 991 2 997 3 1009 3 1013 3 1019 2 1021 5 1031 3 1033 2 1039 3 1049 2 1051 3 1061 3 1063 3 1069 2 1087 2 1091 3 1093 4 1097 3 1103 2 1109 4 1117 3 1123 3 1129 4 1151 1 1153 3 1163 3 1171 3 1181 3 1187 2 1193 3 1201 4 1213 4 1217 3 1223 2 | 1 2 10616831 46 | 2 13 15482669 10497 | 3 37 15485863 201987 | 4 73 15485849 413891 | 5 1021 15485837 263109 | 6 2917 15485857 87560 | 7 15013 15484631 19389 | 8 49681 15485621 3129 | 9 532801 15472811 363 | 10 1065601 15472321 28 | 11 8524807 8524807 1',
  ],
  javascript: `function categories(limit, wanted) {
  const size = Math.floor(limit / 4) + 1;
  const factors = new Array(size).fill(0);
  const block = new Array(65536).fill(0);
  const counts = new Array(32).fill(0);
  const first = new Array(32).fill(0);
  const last = new Array(32).fill(0);
  counts[1] = 1;
  first[1] = 2;
  last[1] = 2;
  let text = "";
  text += "2 1";
  let seen = 1;
  let low = 1;
  const half = Math.floor(limit / 2);
  while (low < half && seen < wanted) {
    let high = low + 65536;
    if (high > half) {
      high = half;
    }
    for (let j = 0; j < 65536; j++) {
      block[j] = 0;
    }
    let stride = 3;
    while (stride * stride < 2 * high) {
      const place = Math.floor(stride / 2);
      if (factors[place] <= 0) {
        let cursor = Math.floor(stride * stride / 2);
        if (cursor < low) {
          const distance = low - cursor + stride - 1;
          const jumps = Math.floor(distance / stride);
          cursor += jumps * stride;
        }
        while (cursor < high) {
          const offset = cursor - low;
          if (block[offset] === 0) {
            block[offset] = stride;
          }
          cursor += stride;
        }
      }
      stride += 2;
    }
    for (let i = low; i < high; i++) {
      const divisor = block[i - low];
      if (i < size) {
        factors[i] = divisor;
      }
      if (divisor === 0 && seen < wanted) {
        const prime = i * 2 + 1;
        let rest = i + 1;
        while (rest % 2 === 0) {
          rest = Math.floor(rest / 2);
        }
        let rank = 1;
        while (rest > 3) {
          const slot = Math.floor(rest / 2);
          let factor = factors[slot];
          if (factor < 0) {
            factor = rest;
          }
          if (factor > 3) {
            const position = Math.floor(factor / 2);
            const depth = 1 - factors[position];
            if (depth > rank) {
              rank = depth;
            }
          }
          rest = Math.floor(rest / factor);
        }
        if (i < size) {
          factors[i] = 0 - rank;
        }
        if (seen < 200) {
          text = \`\${text} \${prime} \${rank}\`;
        }
        if (counts[rank] === 0) {
          first[rank] = prime;
        }
        counts[rank] += 1;
        last[rank] = prime;
        seen += 1;
      }
    }
    low = high;
  }
  for (let k = 1; k < 32; k++) {
    const total = counts[k];
    if (total > 0) {
      const smallest = first[k];
      const largest = last[k];
      text = \`\${text} | \${k} \${smallest} \${largest} \${total}\`;
    }
  }
  return text;
}`,
  python: `def categories(limit, wanted):
    size = (limit // 4) + 1
    factors = [0] * (size)
    block = [0] * (65536)
    counts = [0] * (32)
    first = [0] * (32)
    last = [0] * (32)
    counts[1] = 1
    first[1] = 2
    last[1] = 2
    text = ""
    text += "2 1"
    seen = 1
    low = 1
    half = limit // 2
    while low < half and seen < wanted:
        high = low + 65536
        if high > half:
            high = half
        for j in range(0, 65536):
            block[j] = 0
        stride = 3
        while stride * stride < 2 * high:
            place = stride // 2
            if factors[place] <= 0:
                cursor = stride * stride // 2
                if cursor < low:
                    distance = low - cursor + stride - 1
                    jumps = distance // stride
                    cursor += jumps * stride
                while cursor < high:
                    offset = cursor - low
                    if block[offset] == 0:
                        block[offset] = stride
                    cursor += stride
            stride += 2
        for i in range(low, high):
            divisor = block[i - low]
            if i < size:
                factors[i] = divisor
            if divisor == 0 and seen < wanted:
                prime = i * 2 + 1
                rest = i + 1
                while rest % 2 == 0:
                    rest = rest // 2
                rank = 1
                while rest > 3:
                    slot = rest // 2
                    factor = factors[slot]
                    if factor < 0:
                        factor = rest
                    if factor > 3:
                        position = factor // 2
                        depth = 1 - factors[position]
                        if depth > rank:
                            rank = depth
                    rest = rest // factor
                if i < size:
                    factors[i] = 0 - rank
                if seen < 200:
                    text = f"{text} {prime} {rank}"
                if counts[rank] == 0:
                    first[rank] = prime
                counts[rank] += 1
                last[rank] = prime
                seen += 1
        low = high
    for k in range(1, 32):
        total = counts[k]
        if total > 0:
            smallest = first[k]
            largest = last[k]
            text = f"{text} | {k} {smallest} {largest} {total}"
    return text`,
  go: `func categories(limit int, wanted int) string {
  size := (limit / 4) + 1
  factors := make([]int, size)
  block := make([]int, 65536)
  counts := make([]int, 32)
  first := make([]int, 32)
  last := make([]int, 32)
  counts[1] = 1
  first[1] = 2
  last[1] = 2
  text := ""
  text += "2 1"
  seen := 1
  low := 1
  half := limit / 2
  for low < half && seen < wanted {
    high := low + 65536
    if high > half {
      high = half
    }
    for j := 0; j < 65536; j++ {
      block[j] = 0
    }
    stride := 3
    for stride * stride < 2 * high {
      place := stride / 2
      if factors[place] <= 0 {
        cursor := stride * stride / 2
        if cursor < low {
          distance := low - cursor + stride - 1
          jumps := distance / stride
          cursor += jumps * stride
        }
        for cursor < high {
          offset := cursor - low
          if block[offset] == 0 {
            block[offset] = stride
          }
          cursor += stride
        }
      }
      stride += 2
    }
    for i := low; i < high; i++ {
      divisor := block[i - low]
      if i < size {
        factors[i] = divisor
      }
      if divisor == 0 && seen < wanted {
        prime := i * 2 + 1
        rest := i + 1
        for rest % 2 == 0 {
          rest = rest / 2
        }
        rank := 1
        for rest > 3 {
          slot := rest / 2
          factor := factors[slot]
          if factor < 0 {
            factor = rest
          }
          if factor > 3 {
            position := factor / 2
            depth := 1 - factors[position]
            if depth > rank {
              rank = depth
            }
          }
          rest = rest / factor
        }
        if i < size {
          factors[i] = 0 - rank
        }
        if seen < 200 {
          text = fmt.Sprintf("%v %v %v", text, prime, rank)
        }
        if counts[rank] == 0 {
          first[rank] = prime
        }
        counts[rank] += 1
        last[rank] = prime
        seen += 1
      }
    }
    low = high
  }
  for k := 1; k < 32; k++ {
    total := counts[k]
    if total > 0 {
      smallest := first[k]
      largest := last[k]
      text = fmt.Sprintf("%v | %v %v %v %v", text, k, smallest, largest, total)
    }
  }
  return text
}`,
  rust: `fn categories(limit: i64, wanted: i64) -> String {
  let size = (limit / 4) + 1;
  let mut factors = vec![0; (size) as usize];
  let mut block = vec![0; (65536) as usize];
  let mut counts = vec![0; (32) as usize];
  let mut first = vec![0; (32) as usize];
  let mut last = vec![0; (32) as usize];
  counts[1] = 1;
  first[1] = 2;
  last[1] = 2;
  let mut text = String::from("");
  text.push_str("2 1");
  let mut seen = 1;
  let mut low = 1;
  let half = limit / 2;
  while low < half && seen < wanted {
    let mut high = low + 65536;
    if high > half {
      high = half;
    }
    for j in 0..65536 {
      block[j as usize] = 0;
    }
    let mut stride = 3;
    while stride * stride < 2 * high {
      let place = stride / 2;
      if factors[place as usize] <= 0 {
        let mut cursor = stride * stride / 2;
        if cursor < low {
          let distance = low - cursor + stride - 1;
          let jumps = distance / stride;
          cursor += jumps * stride;
        }
        while cursor < high {
          let offset = cursor - low;
          if block[offset as usize] == 0 {
            block[offset as usize] = stride;
          }
          cursor += stride;
        }
      }
      stride += 2;
    }
    for i in low..high {
      let divisor = block[(i - low) as usize];
      if i < size {
        factors[i as usize] = divisor;
      }
      if divisor == 0 && seen < wanted {
        let prime = i * 2 + 1;
        let mut rest = i + 1;
        while rest % 2 == 0 {
          rest = rest / 2;
        }
        let mut rank = 1;
        while rest > 3 {
          let slot = rest / 2;
          let mut factor = factors[slot as usize];
          if factor < 0 {
            factor = rest;
          }
          if factor > 3 {
            let position = factor / 2;
            let depth = 1 - factors[position as usize];
            if depth > rank {
              rank = depth;
            }
          }
          rest = rest / factor;
        }
        if i < size {
          factors[i as usize] = 0 - rank;
        }
        if seen < 200 {
          text = format!("{} {} {}", text, prime, rank);
        }
        if counts[rank as usize] == 0 {
          first[rank as usize] = prime;
        }
        counts[rank as usize] += 1;
        last[rank as usize] = prime;
        seen += 1;
      }
    }
    low = high;
  }
  for k in 1..32 {
    let total = counts[k as usize];
    if total > 0 {
      let smallest = first[k as usize];
      let largest = last[k as usize];
      text = format!("{} | {} {} {} {}", text, k, smallest, largest, total);
    }
  }
  return text;
}`,
};
