// Work on actual decimal strings. The successor map is shared by every
// permutation of the same digits. Confirm the histogram representation
// in the portable implementations is injective over the reachable terms.
const inputs = [[1], [2], [6]];
function expected([limit]) {
  const next = new Map();
  const signatures = new Map();
  function summarize(text) {
    const sorted = [...text].sort().reverse().join('');
    if (!next.has(sorted)) {
      const term = sorted.replace(/([0-9])\1*/gu, (group) => {
        if (group.length > 10) {
          throw new Error('Digit count exceeds radix');
        }
        return String(group.length) + group[0];
      });
      if (signatures.has(term) && signatures.get(term) !== sorted) {
        throw new Error('Ambiguous summary');
      }
      signatures.set(term, sorted);
      next.set(sorted, term);
    }
    return next.get(sorted);
  }
  let best = 0;
  const winners = [];
  function permutations(prefix, rest, tail) {
    if (!rest) {
      const path = [prefix, ...tail];
      const repeated = path.indexOf(prefix, 1);
      const actual = repeated < 0 ? path : path.slice(0, repeated);
      if (actual.length > best) {
        best = actual.length;
        winners.length = 0;
      }
      if (actual.length === best) {
        winners.push(actual);
      }
      return;
    }
    for (const d of new Set(rest)) {
      if (!prefix && d === '0') {
        continue;
      }
      permutations(prefix + d, rest.replace(d, ''), tail);
    }
  }
  function visit(seed) {
    if (seed) {
      const tail = new Set();
      let term = summarize(seed);
      while (!tail.has(term)) {
        tail.add(term);
        term = summarize(term);
      }
      if (tail.size >= 32) {
        throw new Error('Orbit exceeds buffer');
      }
      if (tail.size + 1 >= best) {
        permutations('', seed, [...tail]);
      }
    }
    if (seed.length < limit) {
      for (let d = 0; d <= (seed ? Number(seed.at(-1)) : 9); d++) {
        if (seed || d) {
          visit(seed + d);
        }
      }
    }
  }
  visit('');
  return winners
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map((path) => [best, ...path].join(' '))
    .join('\n');
}
// Iterate nonincreasing seeds with up to six digits. Each count vector
// encodes one successor. Only expand permutations if the common tail
// could tie the record, checking for a return to the exact seed.
const task = {
  pageid: 7671,
  revision: 417664,
  inputs,
  expected: inputs.map(expected),
  name: `summarize`,
  javascript: `function summarize(limit) {
  let out = "";
  let best = 0;
  let rows = 0;
  const digits = new Array(limit + 1).fill(0);
  digits[0] = 1;
  let length = 1;
  const counts = new Array(10).fill(0);
  const prior = new Array(10).fill(0);
  const history = new Array(32).fill(0);
  const small = new Array(32).fill(0);
  const perm = new Array(limit).fill(0);
  while (length <= limit) {
    for (let i = 0; i < 10; i++) {
      counts[i] = 0;
    }
    for (let i = 0; i < length; i++) {
      const d = digits[i];
      counts[d] += 1;
      perm[i] = d;
    }
    let size = 0;
    let repeated = 0;
    while (repeated === 0) {
      let key = 0;
      for (let i = 0; i < 10; i++) {
        key = key * 11 + counts[i];
        prior[i] = counts[i];
        counts[i] = 0;
      }
      let pos = 0;
      while (pos < size && history[pos] !== key) {
        pos += 1;
      }
      if (pos < size) {
        repeated = 1;
      } else {
        history[size] = key;
        let term = 0;
        for (let i = 0; i < 10; i++) {
          const d = 9 - i;
          const qty = prior[d];
          if (qty > 0) {
            if (term < 1000000) {
              if (qty === 10) {
                term = term * 10;
              }
              term = term * 100 + qty * 10 + d;
            }
            counts[d] += 1;
            if (qty === 10) {
              counts[1] += 1;
              counts[0] += 1;
            } else {
              counts[qty] += 1;
            }
          }
        }
        small[size] = term;
        size += 1;
      }
    }
    if (size + 1 >= best) {
      let more = 1;
      while (more === 1) {
        if (perm[0] > 0) {
          let seed = 0;
          for (let i = 0; i < length; i++) {
            seed = seed * 10 + perm[i];
          }
          let tail = 0;
          while (tail < size && small[tail] !== seed) {
            tail += 1;
          }
          if (tail + 1 >= best) {
            if (tail + 1 > best) {
              best = tail + 1;
              out = "";
              rows = 0;
            }
            if (rows > 0) {
              out += "\\n";
            }
            rows += 1;
            out = \`\${out}\${best}\`;
            out += " ";
            out = \`\${out}\${seed}\`;
            for (let i = 0; i < tail; i++) {
              out += " ";
              let code = history[i];
              for (let j = 0; j < 10; j++) {
                const amount = code % 11;
                if (amount > 0) {
                  const digit = 9 - j;
                  out = \`\${out}\${amount}\${digit}\`;
                }
                code = Math.floor(code / 11);
              }
            }
          }
        }
        let pivot = length - 2;
        while (pivot >= 0 && perm[pivot] >= perm[pivot + 1]) {
          pivot -= 1;
        }
        if (pivot < 0) {
          more = 0;
        } else {
          let last = length - 1;
          while (perm[last] <= perm[pivot]) {
            last -= 1;
          }
          const swap = perm[pivot];
          perm[pivot] = perm[last];
          perm[last] = swap;
          let left = pivot + 1;
          let right = length - 1;
          while (left < right) {
            const item = perm[left];
            perm[left] = perm[right];
            perm[right] = item;
            left += 1;
            right -= 1;
          }
        }
      }
    }
    let place = 0;
    while (place < length && (digits[place] === 9 || (place + 1 < length && digits[place] === digits[place + 1]))) {
      digits[place] = 0;
      place += 1;
    }
    if (place === length) {
      length += 1;
    }
    digits[place] += 1;
  }
  return out;
}`,
  python: `def summarize(limit):
    out = ""
    best = 0
    rows = 0
    digits = [0] * (limit + 1)
    digits[0] = 1
    length = 1
    counts = [0] * (10)
    prior = [0] * (10)
    history = [0] * (32)
    small = [0] * (32)
    perm = [0] * (limit)
    while length <= limit:
        for i in range(0, 10):
            counts[i] = 0
        for i in range(0, length):
            d = digits[i]
            counts[d] += 1
            perm[i] = d
        size = 0
        repeated = 0
        while repeated == 0:
            key = 0
            for i in range(0, 10):
                key = key * 11 + counts[i]
                prior[i] = counts[i]
                counts[i] = 0
            pos = 0
            while pos < size and history[pos] != key:
                pos += 1
            if pos < size:
                repeated = 1
            else:
                history[size] = key
                term = 0
                for i in range(0, 10):
                    d = 9 - i
                    qty = prior[d]
                    if qty > 0:
                        if term < 1000000:
                            if qty == 10:
                                term = term * 10
                            term = term * 100 + qty * 10 + d
                        counts[d] += 1
                        if qty == 10:
                            counts[1] += 1
                            counts[0] += 1
                        else:
                            counts[qty] += 1
                small[size] = term
                size += 1
        if size + 1 >= best:
            more = 1
            while more == 1:
                if perm[0] > 0:
                    seed = 0
                    for i in range(0, length):
                        seed = seed * 10 + perm[i]
                    tail = 0
                    while tail < size and small[tail] != seed:
                        tail += 1
                    if tail + 1 >= best:
                        if tail + 1 > best:
                            best = tail + 1
                            out = ""
                            rows = 0
                        if rows > 0:
                            out += "\\n"
                        rows += 1
                        out = f"{out}{best}"
                        out += " "
                        out = f"{out}{seed}"
                        for i in range(0, tail):
                            out += " "
                            code = history[i]
                            for j in range(0, 10):
                                amount = code % 11
                                if amount > 0:
                                    digit = 9 - j
                                    out = f"{out}{amount}{digit}"
                                code = code // 11
                pivot = length - 2
                while pivot >= 0 and perm[pivot] >= perm[pivot + 1]:
                    pivot -= 1
                if pivot < 0:
                    more = 0
                else:
                    last = length - 1
                    while perm[last] <= perm[pivot]:
                        last -= 1
                    swap = perm[pivot]
                    perm[pivot] = perm[last]
                    perm[last] = swap
                    left = pivot + 1
                    right = length - 1
                    while left < right:
                        item = perm[left]
                        perm[left] = perm[right]
                        perm[right] = item
                        left += 1
                        right -= 1
        place = 0
        while place < length and (digits[place] == 9 or (place + 1 < length and digits[place] == digits[place + 1])):
            digits[place] = 0
            place += 1
        if place == length:
            length += 1
        digits[place] += 1
    return out`,
  go: `func summarize(limit int) string {
  out := ""
  best := 0
  rows := 0
  digits := make([]int, limit + 1)
  digits[0] = 1
  length := 1
  counts := make([]int, 10)
  prior := make([]int, 10)
  history := make([]int, 32)
  small := make([]int, 32)
  perm := make([]int, limit)
  for length <= limit {
    for i := 0; i < 10; i++ {
      counts[i] = 0
    }
    for i := 0; i < length; i++ {
      d := digits[i]
      counts[d] += 1
      perm[i] = d
    }
    size := 0
    repeated := 0
    for repeated == 0 {
      key := 0
      for i := 0; i < 10; i++ {
        key = key * 11 + counts[i]
        prior[i] = counts[i]
        counts[i] = 0
      }
      pos := 0
      for pos < size && history[pos] != key {
        pos += 1
      }
      if pos < size {
        repeated = 1
      } else {
        history[size] = key
        term := 0
        for i := 0; i < 10; i++ {
          d := 9 - i
          qty := prior[d]
          if qty > 0 {
            if term < 1000000 {
              if qty == 10 {
                term = term * 10
              }
              term = term * 100 + qty * 10 + d
            }
            counts[d] += 1
            if qty == 10 {
              counts[1] += 1
              counts[0] += 1
            } else {
              counts[qty] += 1
            }
          }
        }
        small[size] = term
        size += 1
      }
    }
    if size + 1 >= best {
      more := 1
      for more == 1 {
        if perm[0] > 0 {
          seed := 0
          for i := 0; i < length; i++ {
            seed = seed * 10 + perm[i]
          }
          tail := 0
          for tail < size && small[tail] != seed {
            tail += 1
          }
          if tail + 1 >= best {
            if tail + 1 > best {
              best = tail + 1
              out = ""
              rows = 0
            }
            if rows > 0 {
              out += "\\n"
            }
            rows += 1
            out = fmt.Sprintf("%v%v", out, best)
            out += " "
            out = fmt.Sprintf("%v%v", out, seed)
            for i := 0; i < tail; i++ {
              out += " "
              code := history[i]
              for j := 0; j < 10; j++ {
                amount := code % 11
                if amount > 0 {
                  digit := 9 - j
                  out = fmt.Sprintf("%v%v%v", out, amount, digit)
                }
                code = code / 11
              }
            }
          }
        }
        pivot := length - 2
        for pivot >= 0 && perm[pivot] >= perm[pivot + 1] {
          pivot -= 1
        }
        if pivot < 0 {
          more = 0
        } else {
          last := length - 1
          for perm[last] <= perm[pivot] {
            last -= 1
          }
          swap := perm[pivot]
          perm[pivot] = perm[last]
          perm[last] = swap
          left := pivot + 1
          right := length - 1
          for left < right {
            item := perm[left]
            perm[left] = perm[right]
            perm[right] = item
            left += 1
            right -= 1
          }
        }
      }
    }
    place := 0
    for place < length && (digits[place] == 9 || (place + 1 < length && digits[place] == digits[place + 1])) {
      digits[place] = 0
      place += 1
    }
    if place == length {
      length += 1
    }
    digits[place] += 1
  }
  return out
}`,
  rust: `fn summarize(limit: i64) -> String {
  let mut out = String::new();
  let mut best = 0;
  let mut rows = 0;
  let mut digits = vec![0; (limit + 1) as usize];
  digits[(0) as usize] = 1;
  let mut length: i64 = 1;
  let mut counts = vec![0; (10) as usize];
  let mut prior = vec![0; (10) as usize];
  let mut history = vec![0; (32) as usize];
  let mut small = vec![0; (32) as usize];
  let mut perm = vec![0; (limit) as usize];
  while length <= limit {
    for i in 0..10 {
      counts[(i) as usize] = 0;
    }
    for i in 0..length {
      let d = digits[(i) as usize];
      counts[(d) as usize] += 1;
      perm[(i) as usize] = d;
    }
    let mut size = 0;
    let mut repeated = 0;
    while repeated == 0 {
      let mut key: i64 = 0;
      for i in 0..10 {
        key = key * 11 + counts[(i) as usize];
        prior[(i) as usize] = counts[(i) as usize];
        counts[(i) as usize] = 0;
      }
      let mut pos = 0;
      while pos < size && history[(pos) as usize] != key {
        pos += 1;
      }
      if pos < size {
        repeated = 1;
      } else {
        history[(size) as usize] = key;
        let mut term = 0;
        for i in 0..10 {
          let d = 9 - i;
          let qty = prior[(d) as usize];
          if qty > 0 {
            if term < 1000000 {
              if qty == 10 {
                term = term * 10;
              }
              term = term * 100 + qty * 10 + d;
            }
            counts[(d) as usize] += 1;
            if qty == 10 {
              counts[(1) as usize] += 1;
              counts[(0) as usize] += 1;
            } else {
              counts[(qty) as usize] += 1;
            }
          }
        }
        small[(size) as usize] = term;
        size += 1;
      }
    }
    if size + 1 >= best {
      let mut more = 1;
      while more == 1 {
        if perm[(0) as usize] > 0 {
          let mut seed = 0;
          for i in 0..length {
            seed = seed * 10 + perm[(i) as usize];
          }
          let mut tail = 0;
          while tail < size && small[(tail) as usize] != seed {
            tail += 1;
          }
          if tail + 1 >= best {
            if tail + 1 > best {
              best = tail + 1;
              out = String::new();
              rows = 0;
            }
            if rows > 0 {
              out.push_str("\\n");
            }
            rows += 1;
            out = format!("{}{}", out, best);
            out.push_str(" ");
            out = format!("{}{}", out, seed);
            for i in 0..tail {
              out.push_str(" ");
              let mut code = history[(i) as usize];
              for j in 0..10 {
                let amount = code % 11;
                if amount > 0 {
                  let digit = 9 - j;
                  out = format!("{}{}{}", out, amount, digit);
                }
                code = code / 11;
              }
            }
          }
        }
        let mut pivot = length - 2;
        while pivot >= 0 && perm[(pivot) as usize] >= perm[(pivot + 1) as usize] {
          pivot -= 1;
        }
        if pivot < 0 {
          more = 0;
        } else {
          let mut last = length - 1;
          while perm[(last) as usize] <= perm[(pivot) as usize] {
            last -= 1;
          }
          let swap = perm[(pivot) as usize];
          perm[(pivot) as usize] = perm[(last) as usize];
          perm[(last) as usize] = swap;
          let mut left = pivot + 1;
          let mut right = length - 1;
          while left < right {
            let item = perm[(left) as usize];
            perm[(left) as usize] = perm[(right) as usize];
            perm[(right) as usize] = item;
            left += 1;
            right -= 1;
          }
        }
      }
    }
    let mut place = 0;
    while place < length && (digits[(place) as usize] == 9 || (place + 1 < length && digits[(place) as usize] == digits[(place + 1) as usize])) {
      digits[(place) as usize] = 0;
      place += 1;
    }
    if place == length {
      length += 1;
    }
    digits[(place) as usize] += 1;
  }
  return out;
}`,
};
export const summaryOrbits = [task];
