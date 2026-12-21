import { withText } from './strings.mjs';

// Unrestricted Damerau–Levenshtein. For transposition, look back to the
// last crossed pair and account for deletions and insertions in between.
// The first seven distances are prescribed, including CA -> AC -> ABC.
const damerau = withText({
  pageid: 22666,
  revision: 420811,
  name: 'damerau',
  inputs: [
    ['', ''],
    ['', 'abc'],
    ['cat', 'cat'],
    ['form', 'from'],
    ['CA', 'ABC'],
    ['kitten', 'sitting'],
    ['ab', 'ba'],
    ['ABC', 'CA'],
    ['xyz', ''],
    ['😀a', 'a😀'],
    ['book', 'obok'],
  ],
  expected: [0, 3, 0, 1, 2, 3, 1, 2, 3, 1, 1],
  javascript: `function damerau(a, b) {
  const m = ut_scalar_length(a);
  const n = ut_scalar_length(b);
  const w = n + 1;
  const dp = new Array((m + 1) * w).fill(0);
  for (let k = 0; k <= n; k++) {
    dp[k] = k;
  }
  for (let i = 1; i <= m; i++) {
    dp[i * w] = i;
    const c = ut_scalar_at(a, i - 1);
    let last = 0;
    for (let j = 1; j <= n; j++) {
      const t = ut_scalar_at(b, j - 1);
      const idx = i * w + j;
      let best = dp[idx - w - 1];
      if (ut_scalar_compare(c, t) === 0) {
        last = j;
      } else {
        best++;
        let prev = i - 1;
        while (prev > 0 && ut_scalar_compare(ut_scalar_at(a, prev - 1), t) !== 0) {
          prev--;
        }
        if (prev > 0 && last > 0) {
          const swap = dp[(prev - 1) * w + last - 1] + i - prev + j - last - 1;
          if (swap < best) {
            best = swap;
          }
        }
      }
      if (dp[idx - 1] + 1 < best) {
        best = dp[idx - 1] + 1;
      }
      if (dp[idx - w] + 1 < best) {
        best = dp[idx - w] + 1;
      }
      dp[idx] = best;
    }
  }
  return dp[m * w + n];
}`,
  python: `def damerau(a, b):
    m = ut_scalar_length(a)
    n = ut_scalar_length(b)
    width = n + 1
    d = [0] * ((m + 1) * width)
    for k in range(width):
        d[k] = k
    for i in range(m):
        d[(i + 1) * width] = i + 1
        for j in range(n):
            pos = (i + 1) * width + j + 1
            cost = d[pos - width - 1]
            if ut_scalar_at(a, i) != ut_scalar_at(b, j):
                cost += 1
                x = i - 1
                y = j - 1
                while x >= 0 and ut_scalar_at(a, x) != ut_scalar_at(b, j):
                    x -= 1
                while y >= 0 and ut_scalar_at(b, y) != ut_scalar_at(a, i):
                    y -= 1
                if x >= 0 and y >= 0:
                    transposed = d[x * width + y] + (i - x - 1) + 1 + (j - y - 1)
                    if transposed < cost:
                        cost = transposed
            if d[pos - width] < cost:
                cost = d[pos - width] + 1
            if d[pos - 1] < cost:
                cost = d[pos - 1] + 1
            d[pos] = cost
    return d[m * width + n]`,
  go: `func damerau(a string, b string) int {
    n := ut_scalar_length(a)
    m := ut_scalar_length(b)
    stride := n + 1
    dist := make([]int, (m + 1) * stride)
    previous := make([]int, n)
    for k := 1; k <= n; k++ {
        dist[k] = k
    }
    for j := 1; j <= m; j++ {
        dist[j * stride] = j
        last := 0
        for i := 1; i <= n; i++ {
            p := j * stride + i
            score := dist[p - stride - 1]
            if ut_scalar_at(a, i - 1) == ut_scalar_at(b, j - 1) {
                last = i
                previous[i - 1] = j
            } else {
                score++
                prior := previous[i - 1]
                if prior > 0 && last > 0 {
                    swap := dist[(prior - 1) * stride + last - 1] + i - last + j - prior - 1
                    if swap < score {
                        score = swap
                    }
                }
            }
            if dist[p - stride] + 1 < score {
                score = dist[p - stride] + 1
            }
            if dist[p - 1] + 1 < score {
                score = dist[p - 1] + 1
            }
            dist[p] = score
        }
    }
    return dist[m * stride + n]
}`,
  rust: `fn damerau(a: &str, b: &str) -> i64 {
    let n = ut_scalar_length(a);
    let m = ut_scalar_length(b);
    let step = m + 1;
    let mut scores = vec![0; ((n + 1) * step) as usize];
    let mut previous = vec![0; m as usize];
    for k in 0..step {
        scores[k as usize] = k;
    }
    for i in 0..n {
        scores[((i + 1) * step) as usize] = i + 1;
        let mut last = 0;
        for j in 0..m {
            let at = i * step + j;
            let mut best = scores[at as usize];
            if ut_scalar_at(a, i) == ut_scalar_at(b, j) {
                previous[j as usize] = i + 1;
                last = j + 1;
            } else {
                best += 1;
                let earlier = previous[j as usize];
                if earlier > 0 && last > 0 {
                    let before = (earlier - 1) * step + last - 1;
                    let swap = scores[before as usize] + i - earlier + j - last + 1;
                    if swap < best {
                        best = swap;
                    }
                }
            }
            let above = scores[(at + 1) as usize];
            let left = scores[(at + step) as usize];
            if above < best {
                best = above + 1;
            }
            if left < best {
                best = left + 1;
            }
            scores[(at + step + 1) as usize] = best;
        }
    }
    return scores[(n * step + m) as usize];
}`,
});

// Right-to-left comparisons. Determine the bad-character shift on demand,
// then skip shifts incompatible with the already matching suffix.
const haystacks = [
  [
    'alfredo behalf calfskin halfhearted malfunction severalfold alfalfa',
    'alfalfa',
  ],
  ['aababaababaca', 'ababaca'],
  ['baaaaaa', 'aaa'],
  ['bbababa', 'aba'],
  ['zabcdef', 'def'],
  ['xyz', 'XYZ'],
  ['xy', 'xyz'],
  ['', ''],
  ['abc', ''],
  ['', 'x'],
  ['😀ab😀a😀', 'a😀'],
];
const boyer = withText({
  pageid: 14321,
  revision: 417163,
  name: 'boyer',
  inputs: haystacks,
  expected: haystacks.map(([text, pattern]) => {
    const i = text.indexOf(pattern);
    return i < 0 ? -1 : [...text.slice(0, i)].length;
  }),
  javascript: `function boyer(text, pattern) {
  const size = ut_scalar_length(pattern);
  const end = ut_scalar_length(text) - size;
  let start = 0;
  while (start <= end) {
    let j = size - 1;
    while (j >= 0 && ut_scalar_compare(ut_scalar_at(pattern, j), ut_scalar_at(text, start + j)) === 0) {
      j--;
    }
    if (j < 0) {
      return start;
    }
    const bad = ut_scalar_at(text, start + j);
    let shift = 1;
    while (shift <= j && ut_scalar_compare(ut_scalar_at(pattern, j - shift), bad) !== 0) {
      shift++;
    }
    let i = size - 1;
    while (i > j && i >= shift) {
      if (ut_scalar_compare(ut_scalar_at(pattern, i), ut_scalar_at(pattern, i - shift)) === 0) {
        i--;
      } else {
        shift++;
        i = size - 1;
      }
    }
    start += shift;
  }
  return -1;
}`,
  python: `def boyer(text, pattern):
    m = ut_scalar_length(pattern)
    n = ut_scalar_length(text)
    stop = m
    while stop <= n:
        window = ut_scalar_slice(text, stop - m, stop)
        k = m - 1
        while k >= 0 and ut_scalar_at(window, k) == ut_scalar_at(pattern, k):
            k -= 1
        if k < 0:
            return stop - m
        prev = k - 1
        while prev >= 0 and ut_scalar_at(pattern, prev) != ut_scalar_at(window, k):
            prev -= 1
        shift = k - prev
        first = k + 1
        while shift < m and ut_scalar_slice(pattern, first, m) != ut_scalar_slice(pattern, first - shift, m - shift):
            shift += 1
            if shift > first:
                first = shift
        stop += shift
    return -1`,
  go: `func boyer(text string, pattern string) int {
    n := ut_scalar_length(text)
    m := ut_scalar_length(pattern)
    offset := 0
    for offset + m <= n {
        pos := m - 1
        for pos >= 0 && ut_scalar_at(text, offset + pos) == ut_scalar_at(pattern, pos) {
            pos--
        }
        if pos < 0 {
            return offset
        }
        step := 1
        for step <= pos && ut_scalar_at(pattern, pos - step) != ut_scalar_at(text, offset + pos) {
            step++
        }
        suffix := pos + 1
        for suffix < m {
            if suffix >= step && ut_scalar_at(pattern, suffix - step) != ut_scalar_at(pattern, suffix) {
                step++
                suffix = pos + 1
            } else {
                suffix++
            }
        }
        offset += step
    }
    return -1
}`,
  rust: `fn boyer(text: &str, pattern: &str) -> i64 {
    let size = ut_scalar_length(pattern);
    let n = ut_scalar_length(text);
    let mut begin = 0;
    while begin + size <= n {
        let mut i = size - 1;
        while i >= 0 && ut_scalar_at(pattern, i) == ut_scalar_at(text, begin + i) {
            i -= 1;
        }
        if i < 0 {
            return begin;
        }
        let ch = ut_scalar_at(text, begin + i);
        let mut index = i - 1;
        while index >= 0 && ut_scalar_at(pattern, index) != ch {
            index -= 1;
        }
        let mut gap = i - index;
        let mut pos = size - 1;
        while pos > i && pos >= gap {
            if ut_scalar_at(pattern, pos) != ut_scalar_at(pattern, pos - gap) {
                gap += 1;
                pos = size - 1;
            } else {
                pos -= 1;
            }
        }
        begin += gap;
    }
    return -1;
}`,
});

// Modes: fixed range, tail, all but last, and range starting at a match.
// The last form accepts both individual characters and longer needles.
const substring = withText({
  pageid: 2469,
  revision: 418506,
  name: 'extract',
  inputs: [
    ['A🌳Ω😀xy', 1, 1, 3, ''],
    ['A🌳Ω😀xy', 2, 2, 0, ''],
    ['A🌳Ω😀xy', 3, 0, 0, ''],
    ['A🌳Ω😀xy', 4, 0, 3, '🌳'],
    ['A🌳Ω😀xy', 4, 0, 3, 'Ω😀'],
    ['abaaba', 4, 0, 2, 'ba'],
    ['a🌿', 3, 0, 0, ''],
    ['abc', 4, 0, 2, 'x'],
    ['', 3, 0, 0, ''],
    ['xyz', 1, 3, 0, ''],
  ],
  expected: [
    '🌳Ω😀',
    'Ω😀xy',
    'A🌳Ω😀x',
    '🌳Ω😀',
    'Ω😀x',
    'ba',
    'a',
    '',
    '',
    '',
  ],
  javascript: `function extract(text, mode, n, m, needle) {
  const size = ut_scalar_length(text);
  if (mode === 2) {
    return ut_scalar_slice(text, n, size);
  }
  if (mode === 3) {
    if (size === 0) {
      return "";
    }
    return ut_scalar_slice(text, 0, size - 1);
  }
  if (mode === 4) {
    const length = ut_scalar_length(needle);
    for (let i = 0; i + length <= size; i++) {
      if (ut_scalar_compare(ut_scalar_slice(text, i, i + length), needle) === 0) {
        return ut_scalar_slice(text, i, i + m);
      }
    }
    return "";
  }
  return ut_scalar_slice(text, n, n + m);
}`,
  python: `def extract(text, mode, n, m, needle):
    size = ut_scalar_length(text)
    start = n
    stop = n + m
    if mode == 2:
        stop = size
    elif mode == 3:
        start = 0
        stop = size
        if size > 0:
            stop -= 1
    elif mode == 4:
        length = ut_scalar_length(needle)
        start = 0
        while start + length <= size and ut_scalar_slice(text, start, start + length) != needle:
            start += 1
        if start + length > size:
            return ""
        stop = start + m
    return ut_scalar_slice(text, start, stop)`,
  go: `func extract(text string, mode int, n int, m int, needle string) string {
    size := ut_scalar_length(text)
    if mode == 1 {
        return ut_scalar_slice(text, n, n + m)
    }
    if mode == 2 {
        return ut_scalar_slice(text, n, size)
    }
    if mode == 3 {
        if size == 0 {
            return ""
        }
        return ut_scalar_slice(text, 0, size - 1)
    }
    width := ut_scalar_length(needle)
    for i := 0; i + width <= size; i++ {
        j := 0
        for j < width && ut_scalar_at(text, i + j) == ut_scalar_at(needle, j) {
            j++
        }
        if j == width {
            return ut_scalar_slice(text, i, i + m)
        }
    }
    return ""
}`,
  rust: `fn extract(text: &str, mode: i64, n: i64, m: i64, needle: &str) -> String {
    let size = ut_scalar_length(text);
    if mode == 3 {
        if size < 1 {
            return String::new();
        }
        return ut_scalar_slice(text, 0, size - 1);
    }
    if mode == 2 {
        return ut_scalar_slice(text, n, size);
    }
    let mut pos = n;
    if mode == 4 {
        let length = ut_scalar_length(needle);
        pos = 0;
        while pos + length <= size && ut_scalar_compare(&ut_scalar_slice(text, pos, pos + length), needle) != 0 {
            pos += 1;
        }
        if pos + length > size {
            return String::new();
        }
    }
    return ut_scalar_slice(text, pos, pos + m);
}`,
});

// The specification permits retaining whitespace preceding the marker.
// Model a single line and a set of single-character comment markers.
const notes = [
  ['apples, pears # and bananas', '#;'],
  ['apples, pears ; and bananas', '#;'],
  ['  hello; then #more', '#;'],
  [' # leading', '#;'],
  [';whole line', '#;'],
  ['  unmarked  ', '#;'],
  ['', ';'],
  ['a#b', ''],
  ['🍎📝note', '📝#'],
  ['🍎 # fruit', ';'],
];
const comments = withText({
  pageid: 6120,
  revision: 416071,
  name: 'uncomment',
  inputs: notes,
  expected: notes.map(([line, markers]) =>
    line.slice(
      0,
      Math.min(
        line.length,
        ...[...markers].map((ch) => line.indexOf(ch)).filter((pos) => pos >= 0)
      )
    )
  ),
  javascript: `function uncomment(line, markers) {
  const size = ut_scalar_length(line);
  const count = ut_scalar_length(markers);
  for (let i = 0; i < size; i++) {
    const letter = ut_scalar_at(line, i);
    for (let j = 0; j < count; j++) {
      if (ut_scalar_compare(letter, ut_scalar_at(markers, j)) === 0) {
        return ut_scalar_slice(line, 0, i);
      }
    }
  }
  return line;
}`,
  python: `def uncomment(line, markers):
    end = ut_scalar_length(line)
    for i in range(ut_scalar_length(markers)):
        marker = ut_scalar_at(markers, i)
        pos = 0
        while pos < end and ut_scalar_at(line, pos) != marker:
            pos += 1
        end = pos
    return ut_scalar_slice(line, 0, end)`,
  go: `func uncomment(line string, markers string) string {
    end := ut_scalar_length(line)
    for i := end - 1; i >= 0; i-- {
        for j := 0; j < ut_scalar_length(markers); j++ {
            if ut_scalar_at(line, i) == ut_scalar_at(markers, j) {
                end = i
            }
        }
    }
    return ut_scalar_slice(line, 0, end)
}`,
  rust: `fn uncomment(line: &str, markers: &str) -> String {
    let n = ut_scalar_length(line);
    let count = ut_scalar_length(markers);
    let mut result = String::new();
    for i in 0..n {
        let c = ut_scalar_at(line, i);
        for j in 0..count {
            if c == ut_scalar_at(markers, j) {
                return result;
            }
        }
        result.push_str(&c);
    }
    return result;
}`,
});

// Enumerate short test alphabets exhaustively in prefix order. A word
// qualifies exactly when every proper rotation is strictly greater.
// Compare alphabet indices, so the caller can choose an arbitrary order.
function rotationsOracle(alphabet, limit) {
  const symbols = [...alphabet];
  const output = [];
  function visit(indices) {
    if (indices.length === limit) {
      return;
    }
    for (let digit = 0; digit < symbols.length; digit++) {
      const word = [...indices, digit];
      const least = word.slice(1).every((_, offset) => {
        const shift = offset + 1;
        const rotated = word.slice(shift).concat(word.slice(0, shift));
        const first = word.findIndex((value, i) => value !== rotated[i]);
        return first >= 0 && word[first] < rotated[first];
      });
      if (least) {
        output.push(word.map((i) => symbols[i]).join(''));
      }
      visit(word);
    }
  }
  visit([]);
  return output.join(' ');
}
const alphabets = [
  ['01', 5],
  ['abc', 3],
  ['a', 4],
  ['ba', 3],
  ['🍎🌿', 2],
  ['abc', 1],
];
const lyndon = withText({
  pageid: 20283,
  revision: 418314,
  name: 'lyndon',
  inputs: alphabets,
  expected: alphabets.map(([alphabet, n]) => rotationsOracle(alphabet, n)),
  javascript: `function lyndon(alphabet, n) {
  const last = ut_scalar_length(alphabet) - 1;
  const digits = new Array(n).fill(0);
  let length = 1;
  let output = "";
  while (length > 0) {
    if (ut_scalar_length(output) > 0) {
      output += " ";
    }
    for (let i = 0; i < length; i++) {
      output += ut_scalar_at(alphabet, digits[i]);
    }
    for (let j = length; j < n; j++) {
      digits[j] = digits[j - length];
    }
    length = n;
    while (length > 0 && digits[length - 1] === last) {
      length--;
    }
    if (length > 0) {
      digits[length - 1] += 1;
    }
  }
  return output;
}`,
  python: `def lyndon(alphabet, n):
    base = ut_scalar_length(alphabet)
    digits = [0] * n
    digits[0] = -1
    length = 1
    result = ""
    while length > 0:
        digits[length - 1] += 1
        if result != "":
            result += " "
        for i in range(length):
            result += ut_scalar_at(alphabet, digits[i])
        for j in range(length, n):
            digits[j] = digits[j % length]
        length = n
        while length > 0 and digits[length - 1] == base - 1:
            length -= 1
    return result`,
  go: `func lyndon(alphabet string, n int) string {
    highest := ut_scalar_length(alphabet) - 1
    word := make([]int, n)
    output := ""
    size := 1
    for size > 0 {
        for k := 0; k < size; k++ {
            output += ut_scalar_at(alphabet, word[k])
        }
        period := size
        for size < n {
            word[size] = word[size - period]
            size++
        }
        for size > 0 && word[size - 1] == highest {
            size--
        }
        if size > 0 {
            word[size - 1] += 1
            output += " "
        }
    }
    return output
}`,
  rust: `fn lyndon(alphabet: &str, n: i64) -> String {
    let count = ut_scalar_length(alphabet);
    let mut word = vec![0; n as usize];
    let mut result = String::new();
    let mut end = 1;
    while end > 0 {
        for k in 0..end {
            result.push_str(&ut_scalar_at(alphabet, word[k as usize]));
        }
        let mut i = end;
        while i < n {
            word[i as usize] = word[(i % end) as usize];
            i += 1;
        }
        end = n;
        while end > 0 && word[(end - 1) as usize] == count - 1 {
            end -= 1;
        }
        if end > 0 {
            word[(end - 1) as usize] += 1;
            result.push_str(" ");
        }
    }
    return result;
}`,
});
export const textOperations = [damerau, boyer, substring, comments, lyndon];
