// An even squarefree number is 2 mod 4, so a prime has at most one
// qualifying side. Record the hits in order. The independent full sieve
// in experiments/issue-57-session/tetraprimes.mjs checks all three bounds,
// including the fixed buffer of 22000 entries for the 21366 hits.
export const tetraprimes = {
  pageid: 18762,
  revision: 417554,
  name: 'tetraprimes',
  inputs: [[100000], [1000000], [10000000]],
  expected: [
    '8647 15107 20407 20771 21491 23003 23531 24767 24971 27967 29147 33287 34847 36779 42187 42407 42667 43331 43991 46807 46867 51431 52691 52747 53891 54167 58567 63247 63367 69379 71711 73607 73867 74167 76507 76631 76847 80447 83591 84247 86243 87187 87803 89387 93887 97547 97847 98347 99431\n49 31 56 1208 6460\n8293 16553 17389 18289 22153 26893 29209 33409 35509 36293 39233 39829 40493 41809 45589 48109 58393 59629 59753 59981 60493 60913 64013 64921 65713 66169 69221 71329 74093 75577 75853 77689 77933 79393 79609 82913 84533 85853 87589 87701 88681 91153 93889 96017 97381 98453\n46 36 112 1460 10284\n95 67 2 663 6460',
    '885 503 4 756 7712\n866 492 4 832 10284\n1751 995 2 395 6460',
    '10815 5176 4 648 9352\n10551 5069 4 660 10284\n21366 10245 2 330 6460',
  ],
  // Store factors only for numbers coprime to six. Division by three
  // assigns different slots to 6k+1 and 6k+5.
  javascript: `function tetraprimes(limit) {
  const end = limit + 2;
  const factor = new Array(Math.floor(end / 3) + 1).fill(0);
  for (let d = 5; d * d < end; d += 2) {
    if (d % 3 !== 0 && factor[Math.floor(d / 3)] === 0) {
      for (let k = d * d; k < end; k += 2 * d) {
        if (k % 3 !== 0) factor[Math.floor(k / 3)] = d;
      }
    }
  }
  const matches = new Array(22000).fill(0);
  let length = 0;
  for (let p = 211; p < limit; p += 2) {
    if (p % 3 !== 0 && factor[Math.floor(p / 3)] === 0) {
      const step = 2 - p % 4;
      let done = 0;
      for (let offset = 1; offset <= 2; offset++) {
        let n = p + step * offset;
        let count = 1;
        if (offset === 1) {
          n = Math.floor(n / 2);
          count++;
        }
        while (count <= 4) {
          let divisor = 3;
          if (n % 3 !== 0) divisor = factor[Math.floor(n / 3)];
          if (divisor === 0) break;
          n = Math.floor(n / divisor);
          count++;
          if (n % divisor === 0) count = 5;
        }
        if (count !== 4) break;
        done++;
      }
      if (done === 2) {
        matches[length] = p;
        length++;
      }
    }
  }
  let out = "";
  for (let group = 0; group < 3; group++) {
    let count = 0;
    let seven = 0;
    let last = 0;
    let min = limit;
    let max = 0;
    const gaps = new Array(length).fill(0);
    for (let i = 0; i < length; i++) {
      const value = matches[i];
      const side = 2 - value % 4;
      if (group === 2 || side === 2 * group - 1) {
        if (limit === 100000 && group < 2) {
          if (count > 0) out += " ";
          out = \`\${out}\${value}\`;
        }
        if ((value + side) % 7 === 0 || (value + side * 2) % 7 === 0) seven++;
        if (count > 0) {
          const gap = value - last;
          if (gap < min) min = gap;
          if (gap > max) max = gap;
          gaps[count - 1] = gap;
        }
        last = value;
        count++;
      }
    }
    const freq = new Array(max + 1).fill(0);
    for (let i = 0; i < count - 1; i++) freq[gaps[i]]++;
    let total = 0;
    let middle = 0;
    for (let width = min; width <= max; width++) {
      const after = total + freq[width];
      if (total <= Math.floor((count - 2) / 2) && after > Math.floor((count - 2) / 2)) middle += width;
      if (total <= Math.floor((count - 1) / 2) && after > Math.floor((count - 1) / 2)) middle += width;
      total = after;
    }
    const median = Math.floor(middle / 2);
    if (limit === 100000 && group < 2) out += "\\n";
    out = \`\${out}\${count} \${seven} \${min} \${median} \${max}\`;
    if (group < 2) out += "\\n";
  }
  return out;
}`,
  python: `def tetraprimes(limit):
    factors = [0] * (limit // 2 + 1)
    f = 3
    while f * f < limit + 2:
        if factors[f // 2] == 0:
            slot = f * f // 2
            while slot < len(factors):
                if factors[slot] == 0:
                    factors[slot] = f
                slot += f
        f += 2
    hits = [0] * 22000
    size = 0
    candidate = 211
    while candidate < limit:
        if factors[candidate // 2] == 0:
            delta = 2 - candidate % 4
            distance = 2
            while distance > 0:
                x = candidate + distance * delta
                needed = 3
                if x % 2 == 0:
                    x = x // 2
                    needed -= 1
                while factors[x // 2] > 0:
                    prime = factors[x // 2]
                    x = x // prime
                    if x % prime == 0:
                        needed = -1
                        break
                    needed -= 1
                if needed != 0:
                    break
                distance -= 1
            if distance == 0:
                hits[size] = candidate
                size += 1
        candidate += 2
    text = ""
    for mode in range(3):
        prev = 0
        count = 0
        divisible = 0
        largest = 0
        smallest = limit
        gaps = [0] * size
        for i in range(size):
            p = hits[i]
            direction = 2 - p % 4
            if mode == 2 or p % 4 == 3 - 2 * mode:
                if limit == 100000 and mode != 2:
                    if count != 0:
                        text += " "
                    text = f"{text}{p}"
                if (p + direction) % 7 == 0 or (p + 2 * direction) % 7 == 0:
                    divisible += 1
                if prev > 0:
                    g = p - prev
                    if g > largest:
                        largest = g
                    if g < smallest:
                        smallest = g
                    gaps[count] = g
                prev = p
                count += 1
        buckets = [0] * (largest + 1)
        for pos in range(1, count):
            buckets[gaps[pos]] += 1
        median = 0
        for index in range(2):
            target = (count - 2 + index) // 2
            value = smallest
            while buckets[value] <= target:
                target -= buckets[value]
                value += 1
            median += value
        median = median // 2
        if limit == 100000 and mode < 2:
            text += "\\n"
        text = f"{text}{count} {divisible} {smallest} {median} {largest}"
        if mode < 2:
            text += "\\n"
    return text`,
  go: `func tetraprimes(limit int) string {
    factors := make([]int, limit / 2 + 1)
    for d := 3; d * d <= limit + 1; d += 2 {
        if factors[d / 2] == 0 {
            for j := d * d; j <= limit + 1; j += d * 2 {
                factors[j / 2] = d
            }
        }
    }
    selected := make([]int, 22000)
    used := 0
    for p := 211; p < limit; p += 2 {
        if factors[p / 2] == 0 {
            step := 2 - p % 4
            z := (p + step) / 2
            good := 0
            for neighbor := 0; neighbor < 2; neighbor++ {
                parts := 2 - neighbor
                for factors[z / 2] != 0 {
                    f := factors[z / 2]
                    z = z / f
                    if z % f == 0 {
                        parts = 5
                        break
                    }
                    parts++
                }
                if parts != 4 {
                    break
                }
                good++
                z = p + 2 * step
            }
            if good == 2 {
                selected[used] = p
                used++
            }
        }
    }
    answer := ""
    for group := 0; group < 3; group++ {
        previous := 0
        count := 0
        withSeven := 0
        largest := 0
        smallest := limit
        lengths := make([]int, used)
        for i := 0; i < used; i++ {
            value := selected[i]
            offset := 2 - value % 4
            if group == 2 || offset == group * 2 - 1 {
                if limit == 100000 && group < 2 {
                    if count > 0 {
                        answer += " "
                    }
                    answer = fmt.Sprintf("%v%v",answer,value)
                }
                if (value + offset) % 7 == 0 || (value + offset * 2) % 7 == 0 {
                    withSeven++
                }
                if previous != 0 {
                    gap := value - previous
                    lengths[count] = gap
                    if gap > largest {
                        largest = gap
                    }
                    if gap < smallest {
                        smallest = gap
                    }
                }
                previous = value
                count++
            }
        }
        histogram := make([]int, largest + 1)
        for k := 1; k < count; k++ {
            histogram[lengths[k]]++
        }
        below := 0
        middle := 0
        for g := smallest; g <= largest; g++ {
            for index := count - 2; index < count; index++ {
                if index / 2 >= below && index / 2 < below + histogram[g] {
                    middle += g
                }
            }
            below += histogram[g]
        }
        median := middle / 2
        if limit == 100000 && group < 2 {
            answer += "\\n"
        }
        answer = fmt.Sprintf("%v%v %v %v %v %v",answer,count,withSeven,smallest,median,largest)
        if group != 2 {
            answer += "\\n"
        }
    }
    return answer
}`,
  rust: `fn tetraprimes(limit: i64) -> String {
    let mut factors = vec![0; (limit / 2 + 1) as usize];
    let mut d: i64 = 3;
    while d * d < limit + 2 {
        if factors[(d / 2) as usize] == 0 {
            let mut j = d * d / 2;
            while j <= limit / 2 {
                factors[j as usize] = d;
                j += d;
            }
        }
        d += 2;
    }
    let mut hits = vec![0; 22000];
    let mut length: i64 = 0;
    let mut p: i64 = 211;
    while p < limit {
        if factors[(p / 2) as usize] == 0 {
            let side = 2 - p % 4;
            let mut n = p + side * 2;
            let mut required = 3;
            while required > 1 {
                let mut count = 0;
                let mut f = factors[(n / 2) as usize];
                while f != 0 {
                    n = n / f;
                    count += 1;
                    if n % f == 0 {
                        count = 5;
                        break;
                    }
                    f = factors[(n / 2) as usize];
                }
                if count != required {
                    break;
                }
                required -= 1;
                n = (p + side) / 2;
            }
            if required == 1 {
                hits[length as usize] = p;
                length += 1;
            }
        }
        p += 2;
    }
    let mut result = String::new();
    for mode in 0..3 {
        let mut count = 0;
        let mut sevens = 0;
        let mut last = 0;
        let mut gaps = vec![0; length as usize];
        let mut largest = 0;
        let mut smallest = limit;
        for i in 0..length {
            let prime = hits[i as usize];
            let step = 2 - prime % 4;
            if mode == 2 || prime % 4 == 3 - mode * 2 {
                if limit == 100000 && mode < 2 {
                    if count > 0 {
                        result.push_str(" ");
                    }
                    result = format!("{}{}",result,prime);
                }
                if (prime + step) % 7 == 0 || (prime + step * 2) % 7 == 0 {
                    sevens += 1;
                }
                if count > 0 {
                    let width = prime - last;
                    if width > largest {
                        largest = width;
                    }
                    if width < smallest {
                        smallest = width;
                    }
                    gaps[count as usize] = width;
                }
                last = prime;
                count += 1;
            }
        }
        let mut freq = vec![0; (largest + 1) as usize];
        for i in 1..count {
            let space = gaps[i as usize];
            freq[space as usize] += 1;
        }
        let mut middle = 0;
        for k in 0..2 {
            let mut skip = (count - 1 - k) / 2;
            let mut x = smallest;
            while skip >= freq[x as usize] {
                skip -= freq[x as usize];
                x += 1;
            }
            middle += x;
        }
        let median = middle / 2;
        if mode < 2 && limit == 100000 {
            result.push_str("\\n");
        }
        result = format!("{}{} {} {} {} {}",result,count,sevens,smallest,median,largest);
        if mode < 2 {
            result.push_str("\\n");
        }
    }
    return result;
}`,
};
