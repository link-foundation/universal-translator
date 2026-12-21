import { withText } from './strings.mjs';

// Return the shortest possible repeating unit length. Zero indicates
// that even two full copies do not occur before the final truncation.
const binary = [
  '1001110011',
  '1110111011',
  '0010010010',
  '1010101010',
  '1111111111',
  '0100101101',
  '0100100',
  '101',
  '11',
  '00',
  '1',
  '10011001100',
  '',
];
const period = withText({
  pageid: 9549,
  revision: 417584,
  name: 'period',
  inputs: binary.map((text) => [text]),
  expected: binary.map((text) => {
    for (let length = 1; length <= text.length / 2; length++) {
      if (
        text
          .slice(0, length)
          .repeat(Math.ceil(text.length / length))
          .startsWith(text)
      ) {
        return length;
      }
    }
    return 0;
  }),
  javascript: `function period(bits) {
  const size = ut_scalar_length(bits);
  for (let step = 1; step * 2 <= size; step++) {
    let pos = step;
    while (pos < size && ut_scalar_compare(ut_scalar_at(bits, pos), ut_scalar_at(bits, pos % step)) === 0) {
      pos++;
    }
    if (pos === size) {
      return step;
    }
  }
  return 0;
}`,
  python: `def period(bits):
    n = ut_scalar_length(bits)
    width = 1
    while width * 2 <= n:
        if ut_scalar_slice(bits, width, n) == ut_scalar_slice(bits, 0, n - width):
            return width
        width += 1
    return 0`,
  go: `func period(bits string) int {
    n := ut_scalar_length(bits)
    for k := 1; k * 2 <= n; k++ {
        end := n - 1
        for end >= k && ut_scalar_at(bits, end) == ut_scalar_at(bits, end - k) {
            end--
        }
        if end < k {
            return k
        }
    }
    return 0
}`,
  rust: `fn period(bits: &str) -> i64 {
    let n = ut_scalar_length(bits);
    let mut shortest = 0;
    let mut k = n / 2;
    while k > 0 {
        if ut_scalar_slice(bits, 0, n - k) == ut_scalar_slice(bits, k, n) {
            shortest = k;
        }
        k -= 1;
    }
    return shortest;
}`,
});

// First matching scalar index or -1. Derive expected positions with
// native substring search, converting its UTF-16 offsets to scalar units.
const searches = [
  ['ABC ABCDAB ABCDABCDABDE', 'ABCDABD'],
  ['ababababca', 'ababca'],
  ['aaaaaab', 'aaab'],
  ['abc', 'abc'],
  ['a', 'ab'],
  ['abc', 'bcd'],
  ['', ''],
  ['abc', ''],
  ['', 'x'],
  ['😀a🍏🍏a🍏b', '🍏a🍏b'],
  ['bbbb', 'a'],
];
const kmp = withText({
  pageid: 14323,
  revision: 420711,
  name: 'kmp',
  inputs: searches,
  expected: searches.map(([text, pattern]) => {
    const i = text.indexOf(pattern);
    return i < 0 ? -1 : [...text.slice(0, i)].length;
  }),
  javascript: `function kmp(text, pattern) {
  const size = ut_scalar_length(pattern);
  if (size === 0) {
    return 0;
  }
  const prefix = new Array(size).fill(0);
  let length = 0;
  for (let i = 1; i < size; i++) {
    const ch = ut_scalar_at(pattern, i);
    while (length > 0 && ut_scalar_compare(ch, ut_scalar_at(pattern, length)) !== 0) {
      length = prefix[length - 1];
    }
    if (ut_scalar_compare(ch, ut_scalar_at(pattern, length)) === 0) {
      length++;
    }
    prefix[i] = length;
  }
  let matched = 0;
  for (let j = 0; j < ut_scalar_length(text); j++) {
    const letter = ut_scalar_at(text, j);
    while (matched > 0 && ut_scalar_compare(letter, ut_scalar_at(pattern, matched)) !== 0) {
      matched = prefix[matched - 1];
    }
    if (ut_scalar_compare(letter, ut_scalar_at(pattern, matched)) === 0) {
      matched++;
    }
    if (matched === size) {
      return j + 1 - size;
    }
  }
  return -1;
}`,
  python: `def kmp(text, pattern):
    m = ut_scalar_length(pattern)
    if m == 0:
        return 0
    links = [0] * (m + 1)
    i = 1
    length = 0
    while i < m:
        if ut_scalar_at(pattern, i) == ut_scalar_at(pattern, length):
            length += 1
            i += 1
            links[i] = length
        elif length > 0:
            length = links[length]
        else:
            i += 1
    pos = 0
    count = 0
    while pos < ut_scalar_length(text):
        if ut_scalar_at(text, pos) == ut_scalar_at(pattern, count):
            count += 1
            pos += 1
            if count == m:
                return pos - m
        elif count > 0:
            count = links[count]
        else:
            pos += 1
    return -1`,
  go: `func kmp(text string, pattern string) int {
    m := ut_scalar_length(pattern)
    if m == 0 {
        return 0
    }
    fail := make([]int, m + 1)
    fail[0] = -1
    border := -1
    for i := 0; i < m; i++ {
        for border >= 0 && ut_scalar_at(pattern, border) != ut_scalar_at(pattern, i) {
            border = fail[border]
        }
        border++
        fail[i + 1] = border
    }
    hit := 0
    for j := 0; j < ut_scalar_length(text); j++ {
        for hit >= 0 && ut_scalar_at(pattern, hit) != ut_scalar_at(text, j) {
            hit = fail[hit]
        }
        hit++
        if hit == m {
            return j + 1 - m
        }
    }
    return -1
}`,
  rust: `fn kmp(text: &str, pattern: &str) -> i64 {
    let n = ut_scalar_length(text);
    let m = ut_scalar_length(pattern);
    if m == 0 {
        return 0;
    }
    let mut prefix = vec![0; m as usize];
    for i in 1..m {
        let mut j = prefix[(i - 1) as usize];
        while j > 0 && ut_scalar_at(pattern, i) != ut_scalar_at(pattern, j) {
            j = prefix[(j - 1) as usize];
        }
        if ut_scalar_at(pattern, i) == ut_scalar_at(pattern, j) {
            j += 1;
        }
        prefix[i as usize] = j;
    }
    let mut start = 0;
    let mut length = 0;
    while start + m <= n {
        if ut_scalar_at(text, start + length) == ut_scalar_at(pattern, length) {
            length += 1;
            if length == m {
                return start;
            }
        } else if length > 0 {
            let shorter = prefix[(length - 1) as usize];
            start += length - shorter;
            length = shorter;
        } else {
            start += 1;
        }
    }
    return -1;
}`,
});

// Both common subsequences and supersequences use these LCS lengths.
export const suffixScores = {
  javascript: `  const m = ut_scalar_length(a);
  const n = ut_scalar_length(b);
  const stride = n + 1;
  const dp = new Array((m + 1) * stride).fill(0);
  for (let i = m - 1; i >= 0; i--) {
    const letter = ut_scalar_at(a, i);
    for (let j = n - 1; j >= 0; j--) {
      const index = i * stride + j;
      if (ut_scalar_compare(letter, ut_scalar_at(b, j)) === 0) {
        dp[index] = dp[index + stride + 1] + 1;
      } else if (dp[index + stride] > dp[index + 1]) {
        dp[index] = dp[index + stride];
      } else {
        dp[index] = dp[index + 1];
      }
    }
  }`,
  python: `    height = ut_scalar_length(a)
    width = ut_scalar_length(b)
    step = height + 1
    lengths = [0] * (step * (width + 1))
    col = width
    while col > 0:
        col -= 1
        row = height
        while row > 0:
            row -= 1
            index = col * step + row
            if ut_scalar_at(a, row) == ut_scalar_at(b, col):
                lengths[index] = 1 + lengths[index + step + 1]
            elif lengths[index + step] >= lengths[index + 1]:
                lengths[index] = lengths[index + step]
            else:
                lengths[index] = lengths[index + 1]`,
  go: `    m := ut_scalar_length(a)
    n := ut_scalar_length(b)
    step := n + 1
    scores := make([]int, (m + 1) * step)
    for i := m - 1; i >= 0; i-- {
        for j := n - 1; j >= 0; j-- {
            k := i * step + j
            best := scores[k + 1]
            if scores[k + step] > best {
                best = scores[k + step]
            }
            if ut_scalar_at(a, i) == ut_scalar_at(b, j) {
                best = 1 + scores[k + step + 1]
            }
            scores[k] = best
        }
    }`,
  rust: `    let m = ut_scalar_length(a);
    let n = ut_scalar_length(b);
    let width = n + 1;
    let mut scores = vec![0; ((m + 1) * width) as usize];
    for u in 0..m {
        let row = m - 1 - u;
        for v in 0..n {
            let col = n - 1 - v;
            let idx = row * width + col;
            let right = scores[(idx + 1) as usize];
            let down = scores[(idx + width) as usize];
            if ut_scalar_at(a, row) == ut_scalar_at(b, col) {
                scores[idx as usize] = 1 + scores[(idx + width + 1) as usize];
            } else if down > right {
                scores[idx as usize] = down;
            } else {
                scores[idx as usize] = right;
            }
        }
    }`,
};

// Recover a subsequence by following a path through the suffix lengths.
// Equal-length choices advance the second string.
const subsequence = withText({
  pageid: 1203,
  revision: 419869,
  name: 'subsequence',
  inputs: [
    ['1234', '1224533324'],
    ['thisisatest', 'testing123testing'],
    ['abc', 'acb'],
    ['x😀a🍏', '😀b🍏'],
    ['abc', 'ABC'],
    ['', 'abc'],
    ['a', ''],
    ['', ''],
    ['aaaaab', 'baaa'],
  ],
  expected: ['1234', 'tsitest', 'ab', '😀🍏', '', '', '', '', 'aaa'],
  javascript: `function subsequence(a, b) {
${suffixScores.javascript}
  let output = "";
  let row = 0;
  let col = 0;
  while (row < m && col < n) {
    const pos = row * stride + col;
    const ch = ut_scalar_at(a, row);
    if (ut_scalar_compare(ch, ut_scalar_at(b, col)) === 0) {
      output += ch;
      row++;
      col++;
    } else if (dp[pos + stride] > dp[pos + 1]) {
      row++;
    } else {
      col++;
    }
  }
  return output;
}`,
  python: `def subsequence(a, b):
${suffixScores.python}
    result = ""
    pos = 0
    i = 0
    j = 0
    while lengths[pos] > 0:
        if ut_scalar_at(a, i) == ut_scalar_at(b, j):
            result += ut_scalar_at(b, j)
            pos += step + 1
            i += 1
            j += 1
        elif lengths[pos + step] == lengths[pos]:
            j += 1
            pos += step
        else:
            i += 1
            pos += 1
    return result`,
  go: `func subsequence(a string, b string) string {
${suffixScores.go}
    result := ""
    x := 0
    y := 0
    for x < m && y < n {
        p := x * step + y
        if ut_scalar_at(a, x) == ut_scalar_at(b, y) {
            result += ut_scalar_at(a, x)
            x++
            y++
        } else if scores[p + 1] == scores[p] {
            y++
        } else {
            x++
        }
    }
    return result
}`,
  rust: `fn subsequence(a: &str, b: &str) -> String {
${suffixScores.rust}
    let mut answer = String::new();
    let mut i = 0;
    let mut j = 0;
    while i < m && j < n {
        let index = i * width + j;
        let c = ut_scalar_at(a, i);
        if c == ut_scalar_at(b, j) {
            answer.push_str(&c);
            i += 1;
            j += 1;
        } else if scores[(index + width) as usize] > scores[(index + 1) as usize] {
            i += 1;
        } else {
            j += 1;
        }
    }
    return answer;
}`,
});

// Mode 1 reverses everything, 2 reverses each word, 3 reverses word order.
const phrasesToReverse = [
  'rosetta code phrase reversal',
  'one',
  '  a bc ',
  '🌿x aa 😀β',
  '',
  '  ',
];
const reverse = (text) => [...text].reverse().join('');
const phrases = withText({
  pageid: 10409,
  revision: 419932,
  name: 'rearrange',
  inputs: phrasesToReverse.flatMap((text) => [
    [text, 1],
    [text, 2],
    [text, 3],
  ]),
  expected: phrasesToReverse.flatMap((text) => [
    reverse(text),
    text.split(' ').map(reverse).join(' '),
    text.split(' ').reverse().join(' '),
  ]),
  javascript: `function rearrange(text, mode) {
  const size = ut_scalar_length(text);
  let result = "";
  let pos = 0;
  while (pos < size) {
    let source = pos;
    if (mode !== 2) {
      source = size - 1 - pos;
    }
    if (mode === 1 || ut_scalar_compare(ut_scalar_at(text, source), " ") === 0) {
      result += ut_scalar_at(text, source);
      pos++;
    } else if (mode === 2) {
      let end = source;
      while (end < size && ut_scalar_compare(ut_scalar_at(text, end), " ") !== 0) {
        end++;
      }
      pos = end;
      while (end > source) {
        end--;
        result += ut_scalar_at(text, end);
      }
    } else {
      let start = source;
      while (start > 0 && ut_scalar_compare(ut_scalar_at(text, start - 1), " ") !== 0) {
        start--;
      }
      result += ut_scalar_slice(text, start, source + 1);
      pos += source + 1 - start;
    }
  }
  return result;
}`,
  python: `def rearrange(text, mode):
    n = ut_scalar_length(text)
    result = ""
    if mode == 3:
        end = n
        while end > 0:
            start = end
            while start > 0 and ut_scalar_at(text, start - 1) != " ":
                start -= 1
            result += ut_scalar_slice(text, start, end)
            if start > 0:
                result += " "
            end = start - 1
    else:
        begin = 0
        for i in range(n + 1):
            if i == n or (mode == 2 and ut_scalar_at(text, i) == " "):
                j = i
                while j > begin:
                    j -= 1
                    result += ut_scalar_at(text, j)
                if i < n:
                    result += " "
                begin = i + 1
    return result`,
  go: `func rearrange(text string, mode int) string {
    n := ut_scalar_length(text)
    result := ""
    if mode == 2 {
        left := 0
        for right := 0; right <= n; right++ {
            if right == n || ut_scalar_at(text, right) == " " {
                for j := right - 1; j >= left; j-- {
                    result += ut_scalar_at(text, j)
                }
                if right < n {
                    result += " "
                }
                left = right + 1
            }
        }
        return result
    }
    end := n
    for i := n - 1; i >= 0; i-- {
        if mode == 1 {
            result += ut_scalar_at(text, i)
        } else if ut_scalar_at(text, i) == " " {
            result += ut_scalar_slice(text, i + 1, end)
            result += " "
            end = i
        }
    }
    if mode == 3 {
        result += ut_scalar_slice(text, 0, end)
    }
    return result
}`,
  rust: `fn rearrange(text: &str, mode: i64) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    if mode == 1 {
        for k in 0..n {
            result.push_str(&ut_scalar_at(text, n - 1 - k));
        }
    } else if mode == 2 {
        let mut start = 0;
        while start < n {
            let mut end = start;
            while end < n && ut_scalar_at(text, end) != " " {
                end += 1;
            }
            let mut index = end;
            while index > start {
                index -= 1;
                result.push_str(&ut_scalar_at(text, index));
            }
            if end < n {
                result.push_str(" ");
            }
            start = end + 1;
        }
    } else {
        let mut stop = n;
        let mut pos = n;
        while pos > 0 {
            pos -= 1;
            if ut_scalar_at(text, pos) == " " {
                result.push_str(&ut_scalar_slice(text, pos + 1, stop));
                result.push_str(" ");
                stop = pos;
            }
        }
        result.push_str(&ut_scalar_slice(text, 0, stop));
    }
    return result;
}`,
});
export const textPatterns = [period, kmp, subsequence, phrases];
