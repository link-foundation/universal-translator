import { withText } from './strings.mjs';

// Each call counts the distinct specific characters of one list element.
// The first three results are the published [2, 1, 0] example.
const groups = [
  ['ahwiueshaiu', 'ajxxfioaaf', 'ajrdsfroiwr'],
  ['aa', 'a', 'bbcc', 'ddd'],
  ['', 'abAB', 'bbB'],
  ['xxyyzzz'],
  ['aa', 'aa'],
];
const specific = withText({
  pageid: 21333,
  revision: 417641,
  name: 'specific',
  textLists: true,
  inputs: groups.flatMap((words) => words.map((_, index) => [words, index])),
  expected: groups.flatMap((words) =>
    words.map((word, i) => {
      const others = words.filter((_, k) => k !== i).join('');
      return [...new Set(word)].filter(
        (c) => word.split(c).length === 3 && !others.includes(c)
      ).length;
    })
  ),
  javascript: `function specific(words, index) {
  let total = 0;
  const n = ut_scalar_length(words[index]);
  for (let i = 0; i < n; i++) {
    const c = ut_scalar_at(words[index], i);
    let local = 0;
    let other = 0;
    for (let j = 0; j < words.length; j++) {
      for (let k = 0; k < ut_scalar_length(words[j]); k++) {
        if (ut_scalar_compare(ut_scalar_at(words[j], k), c) === 0) {
          if (j === index) {
            local++;
          } else {
            other++;
          }
        }
      }
    }
    if (local === 2 && other === 0) {
      total++;
    }
  }
  return Math.floor(total / 2);
}`,
  python: `def specific(words, index):
    count = 0
    size = ut_scalar_length(words[index])
    for pos in range(size):
        letter = ut_scalar_at(words[index], pos)
        first = 0
        while ut_scalar_at(words[index], first) != letter:
            first += 1
        if first == pos:
            repeats = 0
            for i in range(len(words)):
                for j in range(ut_scalar_length(words[i])):
                    if ut_scalar_at(words[i], j) == letter:
                        if i == index:
                            repeats += 1
                        else:
                            repeats += 3
            if repeats == 2:
                count += 1
    return count`,
  go: `func specific(words []string, index int) int {
    result := 0
    for p := 0; p < ut_scalar_length(words[index]); p++ {
        c := ut_scalar_at(words[index], p)
        before := 0
        after := 0
        elsewhere := 0
        for i := 0; i < len(words); i++ {
            for j := 0; j < ut_scalar_length(words[i]); j++ {
                if c == ut_scalar_at(words[i], j) {
                    if i != index {
                        elsewhere++
                    } else if j < p {
                        before++
                    } else if j > p {
                        after++
                    }
                }
            }
        }
        if before == 0 && after == 1 && elsewhere == 0 {
            result++
        }
    }
    return result
}`,
  rust: `fn specific(words: Vec<String>, index: i64) -> i64 {
    let n = words.len() as i64;
    let size = ut_scalar_length(&words[index as usize]);
    let mut total = 0;
    for pos in 0..size {
        let c = ut_scalar_at(&words[index as usize], pos);
        let mut local = 0;
        for i in 0..size {
            if ut_scalar_at(&words[index as usize], i) == c {
                local += 1;
            }
        }
        if local == 2 {
            let mut found = 0;
            for k in 0..n {
                if k != index {
                    let width = ut_scalar_length(&words[k as usize]);
                    for j in 0..width {
                        if ut_scalar_at(&words[k as usize], j) == c {
                            found = 1;
                        }
                    }
                }
            }
            if found == 0 {
                total += 1;
            }
        }
    }
    return total / 2;
}`,
});

// Store the next reachable boundary at each position. Prefer the first
// dictionary entry that leaves a segmentable suffix. Empty means failure
// or the empty segmentation. A greedy match alone fails on "cars".
const segment = withText({
  pageid: 11633,
  revision: 420459,
  name: 'segment',
  textLists: true,
  inputs: [
    ['cars', ['car', 'ca', 'rs']],
    ['pineapplepen', ['pine', 'apple', 'pen', 'pineapple']],
    ['appleapple', ['apple']],
    ['abcd', ['a', 'ab', 'cd']],
    ['abc', ['a', 'c']],
    ['a', ['', 'a']],
    ['🍊🍎β', ['🍊', '🍎β']],
    ['x', []],
    ['', []],
  ],
  expected: [
    'ca rs',
    'pine apple pen',
    'apple apple',
    'ab cd',
    '',
    'a',
    '🍊 🍎β',
    '',
    '',
  ],
  javascript: `function segment(text, words) {
  const size = ut_scalar_length(text);
  const next = new Array(size + 1).fill(0);
  next[size] = size + 1;
  for (let i = size - 1; i >= 0; i--) {
    let j = 0;
    while (j < words.length && next[i] === 0) {
      const stop = i + ut_scalar_length(words[j]);
      if (stop > i && stop <= size && next[stop] > 0 && ut_scalar_compare(words[j], ut_scalar_slice(text, i, stop)) === 0) {
        next[i] = stop;
      }
      j++;
    }
  }
  let output = "";
  let pos = 0;
  while (pos < size && next[pos] > 0) {
    if (pos > 0) {
      output += " ";
    }
    output += ut_scalar_slice(text, pos, next[pos]);
    pos = next[pos];
  }
  return output;
}`,
  python: `def segment(text, words):
    size = ut_scalar_length(text)
    widths = [0] * (size + 1)
    widths[size] = 1
    pos = size
    while pos > 0:
        pos -= 1
        i = len(words)
        while i > 0:
            i -= 1
            width = ut_scalar_length(words[i])
            stop = pos + width
            if width > 0 and stop <= size and widths[stop] > 0 and ut_scalar_slice(text, pos, stop) == words[i]:
                widths[pos] = width
    answer = ""
    k = 0
    while k < size and widths[k] > 0:
        if k > 0:
            answer += " "
        answer += ut_scalar_slice(text, k, k + widths[k])
        k += widths[k]
    return answer`,
  go: `func segment(text string, words []string) string {
    n := ut_scalar_length(text)
    ends := make([]int, n + 1)
    for i := n - 1; i >= 0; i-- {
        for j := 0; j < len(words); j++ {
            p := i + ut_scalar_length(words[j])
            if ends[i] == 0 && p > i && p <= n && (p == n || ends[p] > 0) && ut_scalar_slice(text, i, p) == words[j] {
                ends[i] = p
            }
        }
    }
    if ends[0] == 0 {
        return ""
    }
    result := ""
    start := 0
    for start < n {
        result += ut_scalar_slice(text, start, ends[start])
        start = ends[start]
        if start < n {
            result += " "
        }
    }
    return result
}`,
  rust: `fn segment(text: &str, words: Vec<String>) -> String {
    let count = words.len() as i64;
    let n = ut_scalar_length(text);
    let mut next = vec![0; (n + 1) as usize];
    next[n as usize] = n + 1;
    for offset in 0..n {
        let start = n - offset - 1;
        for j in 0..count {
            let stop = start + ut_scalar_length(&words[j as usize]);
            if next[start as usize] == 0 && start < stop && stop <= n && next[stop as usize] > 0 && ut_scalar_slice(text, start, stop) == words[j as usize] {
                next[start as usize] = stop;
            }
        }
    }
    let mut result = String::new();
    let mut pos = 0;
    while pos < n && next[pos as usize] > 0 {
        let end = next[pos as usize];
        if pos > 0 {
            result.push_str(" ");
        }
        result.push_str(&ut_scalar_slice(text, pos, end));
        pos = end;
    }
    return result;
}`,
});

// Decimal rendering for nonnegative numbers. The priority languages
// share scalar indexing, but have different native text formatting APIs.
export const decimal = {
  javascript: `function decimal(value) {
  let place = 1;
  while (place <= Math.floor(value / 10)) {
    place *= 10;
  }
  let output = "";
  while (place > 0) {
    const digit = Math.floor(value / place) % 10;
    output += ut_scalar_at("0123456789", digit);
    place = Math.floor(place / 10);
  }
  return output;
}`,
  python: `def decimal(value):
    power = 1
    while power * 10 <= value:
        power *= 10
    output = ""
    while power != 0:
        output += ut_scalar_at("0123456789", value // power % 10)
        power = power // 10
    return output`,
  go: `func decimal(value int) string {
    power := 1
    for value / power >= 10 {
        power *= 10
    }
    output := ""
    for power > 0 {
        digit := value / power % 10
        output += ut_scalar_at("0123456789", digit)
        power = power / 10
    }
    return output
}`,
  rust: `fn decimal(value: i64) -> String {
    let mut power = 1;
    while power <= value / 10 {
        power *= 10;
    }
    let mut result = String::new();
    while power > 0 {
        result.push_str(&ut_scalar_at("0123456789", value / power % 10));
        power = power / 10;
    }
    return result;
}`,
};

const comparisons = [
  ['cat', 'caterpillar'],
  ['🐾🐾🐾', 'β'],
  ['abcd', '123456789', 'abcdef', '1234567'],
  ['a', 'b', ''],
];
const ranked = withText({
  pageid: 13953,
  revision: 415718,
  name: 'ranked',
  textLists: true,
  inputs: comparisons.flatMap((words) => words.map((_, rank) => [words, rank])),
  expected: comparisons.flatMap((words) =>
    [...words]
      .sort((a, b) => [...b].length - [...a].length)
      .map((s) => `${s} ${[...s].length}`)
  ),
  javascript: `${decimal.javascript}

function ranked(words, rank) {
  let result = "";
  for (let i = 0; i < words.length; i++) {
    const size = ut_scalar_length(words[i]);
    let earlier = 0;
    for (let j = 0; j < words.length; j++) {
      const n = ut_scalar_length(words[j]);
      if (n > size || (n === size && j < i)) {
        earlier++;
      }
    }
    if (earlier === rank) {
      result += words[i];
      result += " ";
      result += decimal(size);
    }
  }
  return result;
}`,
  python: `${decimal.python}

def ranked(words, rank):
    size = 0
    for i in range(len(words)):
        if ut_scalar_length(words[i]) > size:
            size = ut_scalar_length(words[i])
    pos = 0
    result = ""
    while size >= 0:
        for j in range(len(words)):
            if ut_scalar_length(words[j]) == size:
                if pos == rank:
                    result += words[j]
                    result += " "
                    result += decimal(size)
                    return result
                pos += 1
        size -= 1
    return result`,
  go: `${decimal.go}

func ranked(words []string, rank int) string {
    result := ""
    for i := 0; i < len(words); i++ {
        size := ut_scalar_length(words[i])
        order := 0
        for j := 0; j < len(words); j++ {
            width := ut_scalar_length(words[j])
            if width > size || (width == size && i > j) {
                order++
            }
        }
        if order == rank {
            result += words[i]
            result += " "
            result += decimal(size)
            return result
        }
    }
    return result
}`,
  rust: `${decimal.rust}

fn ranked(words: Vec<String>, rank: i64) -> String {
    let count = words.len() as i64;
    let mut result = String::new();
    for i in 0..count {
        let n = ut_scalar_length(&words[i as usize]);
        let mut position = 0;
        for j in 0..count {
            let m = ut_scalar_length(&words[j as usize]);
            if m > n || (m == n && j < i) {
                position += 1;
            }
        }
        if position == rank {
            result.push_str(&words[i as usize]);
            result.push_str(" ");
            result.push_str(&decimal(n));
        }
    }
    return result;
}`,
});

const columns = withText({
  pageid: 13979,
  revision: 420637,
  name: 'columns',
  inputs: [
    [
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      [10, 11, 12, 13, 14, 15, 16, 17, 18],
      [19, 20, 21, 22, 23, 24, 25, 26, 27],
    ],
    [
      [10, 101],
      [0, 20],
      [900, 3],
    ],
    [[1], [2], [3]],
  ],
  expected: [
    '[11019,21120,31221,41322,51423,61524,71625,81726,91827]',
    '[100900,101203]',
    '[123]',
  ],
  javascript: `${decimal.javascript}

function columns(a, b, c) {
  let output = "[";
  for (let i = 0; i < a.length; i++) {
    if (i > 0) {
      output += ",";
    }
    output += decimal(a[i]);
    output += decimal(b[i]);
    output += decimal(c[i]);
  }
  output += "]";
  return output;
}`,
  python: `${decimal.python}

def columns(a, b, c):
    result = "["
    i = 0
    while i < len(a):
        result += decimal(a[i])
        result += decimal(b[i])
        result += decimal(c[i])
        i += 1
        if i < len(a):
            result += ","
    result += "]"
    return result`,
  go: `${decimal.go}

func columns(a []int, b []int, c []int) string {
    answer := "["
    for i := 0; i < len(a); i++ {
        if i != 0 {
            answer += ","
        }
        answer += decimal(a[i])
        answer += decimal(b[i])
        answer += decimal(c[i])
    }
    answer += "]"
    return answer
}`,
  rust: `${decimal.rust}

fn columns(a: Vec<i64>, b: Vec<i64>, c: Vec<i64>) -> String {
    let n = a.len() as i64;
    let mut output = String::new();
    output.push_str("[");
    for i in 0..n {
        output.push_str(&decimal(a[i as usize]));
        output.push_str(&decimal(b[i as usize]));
        output.push_str(&decimal(c[i as usize]));
        if i + 1 < n {
            output.push_str(",");
        }
    }
    output.push_str("]");
    return output;
}`,
});
export const wordLists = [specific, segment, ranked, columns];
