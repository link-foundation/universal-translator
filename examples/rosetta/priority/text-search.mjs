import { withText } from './strings.mjs';

// Change only the direction in which each algorithm examines a word.
function affix(suffix) {
  const name = suffix ? 'lcs' : 'lcp';
  const position = (length) => (suffix ? `${length} - 1 - width` : 'width');
  const bounds = (length) =>
    suffix ? `${length} - width, ${length}` : '0, width';
  return withText({
    pageid: suffix ? 12980 : 10558,
    revision: suffix ? 420719 : 420718,
    name,
    textLists: true,
    inputs: [
      ['interspecies', 'interstellar', 'interstate'],
      ['throne', 'throne'],
      ['throne', 'dungeon'],
      ['throne', '', 'throne'],
      ['cheese'],
      [''],
      [],
      ['prefix', 'suffix'],
      ['foo', 'foobar'],
      ['🍎a', '🍎b', '🍎'],
      ['running', 'ring', 'sing'],
      ['α🍎', 'β🍎', '🍎'],
    ].map((words) => [words]),
    expected: suffix
      ? ['', 'throne', '', '', 'cheese', '', '', 'fix', '', '', 'ing', '🍎']
      : ['inters', 'throne', '', '', 'cheese', '', '', '', 'foo', '🍎', '', ''],
    javascript: `function ${name}(words) {
  if (words.length === 0) {
    return "";
  }
  const n = ut_scalar_length(words[0]);
  let width = 0;
  while (width < n) {
    const ch = ut_scalar_at(words[0], ${position('n')});
    for (let i = 1; i < words.length; i++) {
      const m = ut_scalar_length(words[i]);
      if (width >= m || ut_scalar_compare(ch, ut_scalar_at(words[i], ${position('m')})) !== 0) {
        return ut_scalar_slice(words[0], ${bounds('n')});
      }
    }
    width++;
  }
  return words[0];
}`,
    python: `def ${name}(words):
    if len(words) == 0:
        return ""
    n = ut_scalar_length(words[0])
    width = n
    for i in range(1, len(words)):
        m = ut_scalar_length(words[i])
        if m < width:
            width = m
        while ut_scalar_slice(words[0], ${bounds('n')}) != ut_scalar_slice(words[i], ${bounds('m')}):
            width -= 1
    return ut_scalar_slice(words[0], ${bounds('n')})`,
    go: `func ${name}(words []string) string {
    if len(words) == 0 {
        return ""
    }
    last := len(words) - 1
    n := ut_scalar_length(words[last])
    limit := n
    for i := 0; i < last; i++ {
        m := ut_scalar_length(words[i])
        width := 0
        for width < limit && width < m && ut_scalar_at(words[last], ${position('n')}) == ut_scalar_at(words[i], ${position('m')}) {
            width++
        }
        limit = width
    }
    width := limit
    return ut_scalar_slice(words[last], ${bounds('n')})
}`,
    rust: `fn ${name}(words: Vec<String>) -> String {
    let count = words.len() as i64;
    if count == 0 {
        return String::new();
    }
    let n = ut_scalar_length(&words[0]);
    let mut width = n;
    let mut i = count - 1;
    while i > 0 {
        let m = ut_scalar_length(&words[i as usize]);
        while width > m || ut_scalar_slice(&words[0], ${bounds('n')}) != ut_scalar_slice(&words[i as usize], ${bounds('m')}) {
            width -= 1;
        }
        i -= 1;
    }
    return ut_scalar_slice(&words[0], ${bounds('n')});
}`,
  });
}

// In case of a tie select the leftmost occurrence.
const palindrome = withText({
  pageid: 13055,
  revision: 420448,
  name: 'palindrome',
  inputs: [
    'babad',
    'cbbd',
    'a🌿a',
    '',
    'abc',
    'a',
    'forgeeksskeegfor',
    'abacdfgdcaba',
    'aaa',
    'a😀β😀x',
    'baaaab',
  ].map((s) => [s]),
  expected: [
    'bab',
    'bb',
    'a🌿a',
    '',
    'a',
    'a',
    'geeksskeeg',
    'aba',
    'aaa',
    '😀β😀',
    'baaaab',
  ],
  javascript: `function palindrome(text) {
  const size = ut_scalar_length(text);
  let start = 0;
  let length = 0;
  for (let center = 0; center < size * 2 - 1; center++) {
    let a = Math.floor(center / 2);
    let b = center - a;
    while (a >= 0 && b < size && ut_scalar_compare(ut_scalar_at(text, a), ut_scalar_at(text, b)) === 0) {
      if (b - a + 1 > length) {
        start = a;
        length = b - a + 1;
      }
      a--;
      b++;
    }
  }
  return ut_scalar_slice(text, start, start + length);
}`,
  python: `def palindrome(text):
    size = ut_scalar_length(text)
    length = size
    while length > 0:
        for i in range(size - length + 1):
            left = i
            right = i + length - 1
            while left < right and ut_scalar_at(text, left) == ut_scalar_at(text, right):
                left += 1
                right -= 1
            if left >= right:
                return ut_scalar_slice(text, i, i + length)
        length -= 1
    return ""`,
  go: `func palindrome(text string) string {
    n := ut_scalar_length(text)
    first := 0
    best := 0
    for i := 0; i < n; i++ {
        for j := i + best; j < n; j++ {
            left := i
            right := j
            for left < right && ut_scalar_at(text, left) == ut_scalar_at(text, right) {
                left++
                right--
            }
            if left >= right {
                first = i
                best = j - i + 1
            }
        }
    }
    return ut_scalar_slice(text, first, first + best)
}`,
  rust: `fn palindrome(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut begin = 0;
    let mut end = 0;
    for mid in 0..n {
        for gap in 0..2 {
            let mut left = mid;
            let mut right = mid + gap;
            while left >= 0 && right < n && ut_scalar_at(text, left) == ut_scalar_at(text, right) {
                left -= 1;
                right += 1;
            }
            if right - left - 1 > end - begin {
                begin = left + 1;
                end = right;
            }
        }
    }
    return ut_scalar_slice(text, begin, end);
}`,
});

// The first two distances are given by the task, followed by elementary
// insertion, deletion, transposition, and Unicode scalar cases.
const distance = withText({
  pageid: 6587,
  revision: 420269,
  name: 'distance',
  inputs: [
    ['kitten', 'sitting'],
    ['rosettacode', 'raisethysword'],
    ['', 'abc'],
    ['xy', ''],
    ['', ''],
    ['ab', 'ba'],
    ['a🌿b', 'ab'],
    ['🌿', 'x'],
    ['abc', 'abc'],
    ['gnittis', 'nettik'],
  ],
  expected: [3, 8, 3, 2, 0, 2, 1, 1, 0, 3],
  javascript: `function distance(a, b) {
  const m = ut_scalar_length(a);
  const n = ut_scalar_length(b);
  const row = new Array(n + 1).fill(0);
  for (let k = 0; k <= n; k++) {
    row[k] = k;
  }
  for (let i = 1; i <= m; i++) {
    let diagonal = row[0];
    row[0] = i;
    const ch = ut_scalar_at(a, i - 1);
    for (let j = 1; j <= n; j++) {
      const above = row[j];
      let best = diagonal;
      if (ut_scalar_compare(ch, ut_scalar_at(b, j - 1)) !== 0) {
        best++;
      }
      if (above + 1 < best) {
        best = above + 1;
      }
      if (row[j - 1] + 1 < best) {
        best = row[j - 1] + 1;
      }
      row[j] = best;
      diagonal = above;
    }
  }
  return row[n];
}`,
  python: `def distance(a, b):
    height = ut_scalar_length(a)
    width = ut_scalar_length(b) + 1
    cells = [0] * (width * (height + 1))
    for k in range(width):
        cells[k] = k
    for i in range(1, height + 1):
        offset = i * width
        cells[offset] = i
        for j in range(1, width):
            index = offset + j
            cost = cells[index - width - 1]
            if ut_scalar_at(a, i - 1) != ut_scalar_at(b, j - 1):
                cost += 1
            if cells[index - width] < cost:
                cost = cells[index - width] + 1
            if cells[index - 1] < cost:
                cost = cells[index - 1] + 1
            cells[index] = cost
    return cells[height * width + width - 1]`,
  go: `func distance(a string, b string) int {
    n := ut_scalar_length(a)
    column := make([]int, n + 1)
    for k := 1; k <= n; k++ {
        column[k] = k
    }
    for j := 0; j < ut_scalar_length(b); j++ {
        prior := j
        column[0] = j + 1
        for i := 0; i < n; i++ {
            if ut_scalar_at(a, i) != ut_scalar_at(b, j) {
                if column[i] < prior {
                    prior = column[i]
                }
                if column[i + 1] < prior {
                    prior = column[i + 1]
                }
                prior++
            }
            old := column[i + 1]
            column[i + 1] = prior
            prior = old
        }
    }
    return column[n]
}`,
  rust: `fn distance(a: &str, b: &str) -> i64 {
    let rows = ut_scalar_length(a);
    let cols = ut_scalar_length(b);
    let mut scores = vec![0; (cols + 1) as usize];
    for k in 0..cols {
        scores[(k + 1) as usize] = k + 1;
    }
    for i in 0..rows {
        let mut left = i + 1;
        for j in 0..cols {
            let mut value = scores[j as usize];
            if ut_scalar_at(a, i) != ut_scalar_at(b, j) {
                value += 1;
            }
            if left + 1 < value {
                value = left + 1;
            }
            if scores[(j + 1) as usize] + 1 < value {
                value = scores[(j + 1) as usize] + 1;
            }
            scores[j as usize] = left;
            left = value;
        }
        scores[cols as usize] = left;
    }
    return scores[cols as usize];
}`,
});

// Independent oracle using frequency maps, sorted by Unicode scalar value.
function distinctOnce(words, each) {
  const count = (text) => {
    const freq = new Map();
    for (const ch of text) {
      freq.set(ch, (freq.get(ch) ?? 0) + 1);
    }
    return freq;
  };
  const maps = each ? words.map(count) : [count(words.join(''))];
  return [...(maps[0]?.keys() ?? [])]
    .filter((ch) => maps.every((m) => m.get(ch) === 1))
    .sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
    .join('');
}

function letterCases(each) {
  return [
    each
      ? ['1a3c52debeffd', '2b6178c97a938stf', '3ycxdb1fgxa2yz']
      : ['133252abcdeeffd', 'a6789798st', 'yxcdfgxcyz'],
    ['xa', 'ab', 'xa'],
    ['x😀aβ', 'β😀β', '😀β'],
    ['dcacb'],
    ['aa', 'bb'],
    ['ab', ''],
    [''],
    [],
  ];
}
function uniqueLetters(each) {
  const cases = letterCases(each);
  const name = each ? 'onceEach' : 'onceOverall';
  return withText({
    pageid: each ? 13614 : 13607,
    revision: each ? 420681 : 420680,
    name,
    textLists: true,
    inputs: cases.map((words) => [words]),
    expected: cases.map((words) => distinctOnce(words, each)),
    javascript: `function ${name}(words) {
  let output = "";
  let previous = "";
  let more = 1;
  while (more === 1) {
    more = 0;
    let next = "";
    for (let i = 0; i < words.length; i++) {
      for (let k = 0; k < ut_scalar_length(words[i]); k++) {
        const c = ut_scalar_at(words[i], k);
        if (ut_scalar_compare(c, previous) > 0 && (more === 0 || ut_scalar_compare(c, next) < 0)) {
          next = c;
          more = 1;
        }
      }
    }
    if (more === 1) {
      let score = 0;
      for (let j = 0; j < words.length; j++) {
        let hits = 0;
        for (let p = 0; p < ut_scalar_length(words[j]); p++) {
          if (ut_scalar_compare(next, ut_scalar_at(words[j], p)) === 0) {
            hits++;
          }
        }
        ${each ? 'if (hits === 1) {\n          score++;\n        }' : 'score += hits;'}
      }
      if (score === ${each ? 'words.length' : '1'}) {
        output += next;
      }
      previous = next;
    }
  }
  return output;
}`,
    python: `def ${name}(words):
    output = ""
    previous = ""
    more = 1
    while more == 1:
        candidate = ""
        for i in range(len(words)):
            for j in range(ut_scalar_length(words[i])):
                ch = ut_scalar_at(words[i], j)
                if ch > previous and (candidate == "" or ch < candidate):
                    candidate = ch
        if candidate == "":
            more = 0
        remaining = ${each ? 'len(words)' : '1'}
        for k in range(len(words)):
            count = 0
            for pos in range(ut_scalar_length(words[k])):
                if ut_scalar_at(words[k], pos) == candidate:
                    count += 1
            ${each ? 'if count == 1:\n                remaining -= 1' : 'remaining -= count'}
        if remaining == 0:
            output += candidate
        previous = candidate
    return output`,
    go: `func ${name}(words []string) string {
    result := ""
    prev := ""
    more := 1
    for more == 1 {
        next := ""
        more = 0
        for i := 0; i < len(words); i++ {
            for j := 0; j < ut_scalar_length(words[i]); j++ {
                letter := ut_scalar_at(words[i], j)
                if letter > prev && (more == 0 || letter < next) {
                    next = letter
                    more = 1
                }
            }
        }
        if more == 1 {
            score := 0
            for k := 0; k < len(words); k++ {
                hits := 0
                pos := ut_scalar_length(words[k])
                for pos > 0 {
                    pos--
                    if ut_scalar_at(words[k], pos) == next {
                        hits++
                    }
                }
                ${each ? 'if hits == 1 {\n                    score++\n                }' : 'score += hits'}
            }
            if score == ${each ? 'len(words)' : '1'} {
                result += next
            }
            prev = next
        }
    }
    return result
}`,
    rust: `fn ${name}(words: Vec<String>) -> String {
    let n = words.len() as i64;
    let mut result = String::new();
    let mut prev = String::new();
    let mut more = 1;
    while more == 1 {
        let mut candidate = String::new();
        more = 0;
        for i in 0..n {
            let size = ut_scalar_length(&words[i as usize]);
            for j in 0..size {
                let c = ut_scalar_at(&words[i as usize], j);
                if c > prev && (more == 0 || c < candidate) {
                    candidate = c;
                    more = 1;
                }
            }
        }
        if more == 1 {
            let mut score = 0;
            for k in 0..n {
                let limit = ut_scalar_length(&words[k as usize]);
                let mut count = 0;
                for p in 0..limit {
                    if ut_scalar_at(&words[k as usize], p) == candidate {
                        count += 1;
                    }
                }
                ${each ? 'if count == 1 {\n                    score += 1;\n                }' : 'score += count;'}
            }
            if score == ${each ? 'n' : '1'} {
                result.push_str(&candidate);
            }
            prev = candidate;
        }
    }
    return result;
}`,
  });
}
export const textSearch = [
  affix(false),
  affix(true),
  palindrome,
  distance,
  uniqueLetters(false),
  uniqueLetters(true),
];
