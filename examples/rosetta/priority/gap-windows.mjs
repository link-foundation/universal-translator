import { table, withSieve } from './odd-sieve.mjs';
const { primes } = table(1000000);
const differences = primes.slice(1).map((p, i) => p - primes[i]);
function longest(direction) {
  let best = [];
  for (let i = 0; i < differences.length; i++) {
    let k = i + 1;
    while (direction * (differences[k] - differences[k - 1]) > 0) {
      k++;
    }
    if (k + 1 - i > best.length) {
      best = primes.slice(i, k + 1);
    }
  }
  return best.join(' ');
}
const sources = withSieve({
  name: `windows`,
  javascript: `function windows(limit, direction) {
  let out = "";
  let previous = 2;
  let prior = 0;
  let length = 1;
  let best = 0;
  let maximum = 0;
  let start = 2;
  let first = 2;
  let last = 2;
  for (let i = 1; i < half; i++) {
    if (marked[i] === 0) {
      const value = 2 * i + 1;
      const gap = value - previous;
      if (gap > maximum) {
        maximum = gap;
      }
      if (length > 1 && (gap - prior) * direction > 0) {
        length += 1;
      } else {
        start = previous;
        length = 2;
      }
      if (length > best) {
        best = length;
        first = start;
        last = value;
      }
      if (direction === 2 && gap > 36) {
        let root = 7;
        while (root * root < gap) {
          root += 1;
        }
        if (root * root === gap) {
          if (out !== "") {
            out += " ";
          }
          out = \`\${out}\${previous}\`;
          out += " ";
          out = \`\${out}\${value}\`;
        }
      }
      previous = value;
      prior = gap;
    }
  }
  if (direction === 0) {
    out = \`\${out}\${maximum}\`;
  }
  if (direction === 1 || direction === -1) {
    out = \`\${out}\${first}\`;
    const offset = Math.floor((first - 1) / 2);
    const end = Math.floor(last / 2);
    for (let j = offset + 1; j < end + 1; j++) {
      if (marked[j] === 0) {
        const term = 2 * j + 1;
        out += " ";
        out = \`\${out}\${term}\`;
      }
    }
  }
  return out;
}`,
  python: `def windows(limit, direction):
    out = ""
    previous = 2
    prior = 0
    length = 1
    best = 0
    maximum = 0
    start = 2
    first = 2
    last = 2
    for i in range(1, half):
        if marked[i] == 0:
            value = 2 * i + 1
            gap = value - previous
            if gap > maximum:
                maximum = gap
            if length > 1 and (gap - prior) * direction > 0:
                length += 1
            else:
                start = previous
                length = 2
            if length > best:
                best = length
                first = start
                last = value
            if direction == 2 and gap > 36:
                root = 7
                while root * root < gap:
                    root += 1
                if root * root == gap:
                    if out != "":
                        out += " "
                    out = f"{out}{previous}"
                    out += " "
                    out = f"{out}{value}"
            previous = value
            prior = gap
    if direction == 0:
        out = f"{out}{maximum}"
    if direction == 1 or direction == -1:
        out = f"{out}{first}"
        offset = (first - 1) // 2
        end = last // 2
        for j in range(offset + 1, end + 1):
            if marked[j] == 0:
                term = 2 * j + 1
                out += " "
                out = f"{out}{term}"
    return out`,
  go: `func windows(limit int, direction int) string {
  out := ""
  previous := 2
  prior := 0
  length := 1
  best := 0
  maximum := 0
  start := 2
  first := 2
  last := 2
  for i := 1; i < half; i++ {
    if marked[i] == 0 {
      value := 2 * i + 1
      gap := value - previous
      if gap > maximum {
        maximum = gap
      }
      if length > 1 && (gap - prior) * direction > 0 {
        length += 1
      } else {
        start = previous
        length = 2
      }
      if length > best {
        best = length
        first = start
        last = value
      }
      if direction == 2 && gap > 36 {
        root := 7
        for root * root < gap {
          root += 1
        }
        if root * root == gap {
          if out != "" {
            out += " "
          }
          out = fmt.Sprintf("%v%v", out, previous)
          out += " "
          out = fmt.Sprintf("%v%v", out, value)
        }
      }
      previous = value
      prior = gap
    }
  }
  if direction == 0 {
    out = fmt.Sprintf("%v%v", out, maximum)
  }
  if direction == 1 || direction == -1 {
    out = fmt.Sprintf("%v%v", out, first)
    offset := (first - 1) / 2
    end := last / 2
    for j := offset + 1; j < end + 1; j++ {
      if marked[j] == 0 {
        term := 2 * j + 1
        out += " "
        out = fmt.Sprintf("%v%v", out, term)
      }
    }
  }
  return out
}`,
  rust: `fn windows(limit: i64, direction: i64) -> String {
  let mut out = String::new();
  let mut previous = 2;
  let mut prior = 0;
  let mut length = 1;
  let mut best = 0;
  let mut maximum = 0;
  let mut start = 2;
  let mut first = 2;
  let mut last = 2;
  for i in 1..half {
    if marked[(i) as usize] == 0 {
      let value = 2 * i + 1;
      let gap = value - previous;
      if gap > maximum {
        maximum = gap;
      }
      if length > 1 && (gap - prior) * direction > 0 {
        length += 1;
      } else {
        start = previous;
        length = 2;
      }
      if length > best {
        best = length;
        first = start;
        last = value;
      }
      if direction == 2 && gap > 36 {
        let mut root = 7;
        while root * root < gap {
          root += 1;
        }
        if root * root == gap {
          if out != "" {
            out.push_str(" ");
          }
          out = format!("{}{}", out, previous);
          out.push_str(" ");
          out = format!("{}{}", out, value);
        }
      }
      previous = value;
      prior = gap;
    }
  }
  if direction == 0 {
    out = format!("{}{}", out, maximum);
  }
  if direction == 1 || direction == -1 {
    out = format!("{}{}", out, first);
    let offset = (first - 1) / 2;
    let end = last / 2;
    for j in offset + 1..end + 1 {
      if marked[(j) as usize] == 0 {
        let term = 2 * j + 1;
        out.push_str(" ");
        out = format!("{}{}", out, term);
      }
    }
  }
  return out;
}`,
});
const largest = {
  pageid: 14006,
  revision: 420712,
  ...sources,
  inputs: [
    [100, 0],
    [1000000, 0],
  ],
  expected: [100, 1000000].map((limit) =>
    String(
      differences.reduce(
        (a, d, i) => (primes[i + 1] < limit ? Math.max(a, d) : a),
        0
      )
    )
  ),
};
const square = {
  pageid: 14015,
  revision: 420697,
  ...sources,
  inputs: [[1000000, 2]],
  expected: [
    differences
      .flatMap((d, i) =>
        d > 36 && Number.isInteger(Math.sqrt(d)) ? primes.slice(i, i + 2) : []
      )
      .join(' '),
  ],
};
const monotone = {
  pageid: 13555,
  revision: 418414,
  ...sources,
  inputs: [
    [1000000, 1],
    [1000000, -1],
  ],
  expected: [longest(1), longest(-1)],
};
export const gapWindows = [largest, square, monotone];
