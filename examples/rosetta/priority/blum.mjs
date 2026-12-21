import { withSieve } from './odd-sieve.mjs';

// For products below 3 * limit the larger prime is below limit.
// Store only addresses congruent to one modulo four. In JavaScript
// pack two addresses in a slot to keep native target allocations small.
// Check ranks and percentages with experiments/issue-57-session/blum-integers.mjs.
export const blum = {
  pageid: 18669,
  revision: 417159,
  name: 'blum',
  inputs: [[3000000]],
  expected: [
    '21 33 57 69 77 93 129 133 141 161 177 201 209 213 217 237 249 253 301 309 321 329 341 381 393 413 417 437 453 469 473 489 497 501 517 537 553 573 581 589 597 633 649 669 681 713 717 721 737 749 524273 2075217 4275533 6521629 8802377 25.001 25.017 24.997 24.985',
  ],
  ...withSieve({
    javascript: `function blum(limit) {
  const end = 3 * limit;
  const products = new Array(Math.floor(end / 8) + 1).fill(0);
  for (let a = 3; a * a < end; a += 4) {
    if (marked[Math.floor(a / 2)] === 0) {
      for (let b = a + 4; a * b < end; b += 4) {
        if (marked[Math.floor(b / 2)] === 0) {
          const value = a * b;
          const slot = Math.floor(value / 8);
          if (value % 8 === 1) {
            products[slot] += 1;
          } else {
            products[slot] += 2;
          }
        }
      }
    }
  }
  let out = "";
  let rank = 0;
  const counts = new Array(10).fill(0);
  for (let n = 1; n < end; n += 4) {
    const pair = products[Math.floor(n / 8)];
    if ((n % 8 === 1 && pair % 2 === 1) || (n % 8 === 5 && pair >= 2)) {
      rank++;
      counts[n % 10] += 1;
      if (rank <= 50 || rank === 26828 || rank % 100000 === 0) {
        out = \`\${out}\${n} \`;
      }
      if (rank === 400000) break;
    }
  }
  for (let d = 1; d < 10; d += 2) {
    if (d !== 5) {
      const rate = Math.floor((counts[d] * 100000 + Math.floor(rank / 2)) / rank);
      const whole = Math.floor(rate / 1000);
      const x = Math.floor(rate / 100) % 10;
      const y = Math.floor(rate / 10) % 10;
      const z = rate % 10;
      out = \`\${out}\${whole}.\${x}\${y}\${z}\`;
      if (d !== 9) out += " ";
    }
  }
  return out;
}`,
    python: `def blum(limit):
    bound = limit * 3
    flags = [0] * (bound // 4 + 1)
    i = 1
    while (2 * i + 1) * (2 * i + 1) < bound:
        if marked[i] == 0:
            left = 2 * i + 1
            right = left + 4
            while right * left < bound:
                if marked[right // 2] == 0:
                    flags[left * right // 4] = 1
                right += 4
        i += 2
    hist = [0] * 10
    k = 0
    answer = ""
    for j in range(len(flags)):
        if flags[j] == 1:
            k += 1
            term = 4 * j + 1
            hist[term % 10] += 1
            if k < 51 or k == 26828 or k % 100000 == 0:
                answer = f"{answer}{term} "
            if k == 400000:
                break
    for digit in range(10):
        if hist[digit] > 0:
            t = (100000 * hist[digit] + k // 2) // k
            w = t // 1000
            frac = t % 1000
            answer = f"{answer}{w}."
            if frac < 100:
                answer += "0"
            if frac < 10:
                answer += "0"
            answer = f"{answer}{frac}"
            if digit != 9:
                answer += " "
    return answer`,
    go: `func blum(limit int) string {
    bound := 3 * limit
    present := make([]int, bound / 4 + 1)
    for small := 3; small * small < bound; small += 4 {
        if marked[small / 2] == 0 {
            large := (bound - 1) / small
            large -= (large + 1) % 4
            for large > small {
                if marked[large / 2] == 0 {
                    present[large * small / 4] = 1
                }
                large -= 4
            }
        }
    }
    text := ""
    totals := make([]int, 10)
    size := 0
    for value := 21; value < bound; value += 4 {
        if present[value / 4] != 0 {
            size++
            totals[value % 10]++
            if size <= 50 || size == 26828 || size % 100000 == 0 {
                text = fmt.Sprintf("%v%v ", text, value)
            }
            if size == 400000 {
                break
            }
        }
    }
    for k := 1; k < 10; k += 2 {
        if k != 5 {
            scaled := (200000 * totals[k] + size) / (size * 2)
            a := scaled / 1000
            b := scaled / 100 % 10
            c := scaled / 10 % 10
            d := scaled % 10
            text = fmt.Sprintf("%v%v.%v%v%v", text, a, b, c, d)
            if k < 9 {
                text += " "
            }
        }
    }
    return text
}`,
    rust: `fn blum(limit: i64) -> String {
    let end = limit * 3;
    let mut found = vec![0; (end / 4 + 1) as usize];
    let mut i = 3;
    while i * i < end {
        if marked[(i / 2) as usize] == 0 {
            let mut j = i + 4;
            let mut product = j * i;
            while product < end {
                if marked[(j / 2) as usize] == 0 {
                    found[(product / 4) as usize] = 1;
                }
                product += 4 * i;
                j += 4;
            }
        }
        i += 4;
    }
    let mut result = String::new();
    let mut freq = vec![0; 10];
    let mut count: i64 = 0;
    for slot in 0..found.len() as i64 {
        if found[slot as usize] == 1 {
            let number = slot * 4 + 1;
            freq[(number % 10) as usize] += 1;
            count += 1;
            if count <= 50 || count == 26828 || count % 100000 == 0 {
                result = format!("{}{} ", result, number);
            }
            if count >= 400000 {
                break;
            }
        }
    }
    for digit in 0..10 {
        if freq[digit as usize] > 0 {
            let units = (freq[digit as usize] * 100000 + count / 2) / count;
            let integer = units / 1000;
            let part = units % 1000;
            result = format!("{}{}.", result, integer);
            if part < 100 {
                result.push_str("0");
            }
            if part < 10 {
                result.push_str("0");
            }
            result = format!("{}{}", result, part);
            if digit < 9 {
                result.push_str(" ");
            }
        }
    }
    return result;
}`,
  }),
};
