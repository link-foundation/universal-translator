import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };

// The four independently written algorithms use the repository's verified
// scalar primitives. Include only the ones each source calls.
const operations = {
  TextItem: 'ut_scalar_at',
  TextCharacters: 'ut_scalar_characters',
  TextLength: 'ut_scalar_length',
  TextSlice: 'ut_scalar_slice',
  TextCompare: 'ut_scalar_compare',
};
function withText(task) {
  for (const language of ['javascript', 'python', 'go', 'rust']) {
    const comment = language === 'python' ? '#' : '//';
    const helpers = Object.entries(operations)
      .filter(
        ([, name]) =>
          task[language].includes(name) ||
          (task.textLists && name === 'ut_scalar_characters')
      )
      .map(
        ([op, name]) =>
          `${comment} Universal Translator Unicode scalar operation: ${name}\n${runtime[language][op].replaceAll('@NAME@', name)}`
      );
    task[language] = [...helpers, task[language]].join('\n\n');
  }
  return task;
}

const pairs = [
  ['the three truths', 'th'],
  ['ababababab', 'abab'],
  ['aaaaa', 'aa'],
  ['🍏a🍏a🍏', '🍏a'],
  ['abc', 'abcd'],
  ['', 'a'],
  ['hello', ''],
  ['xyxy', 'xy'],
  ['baab', 'aa'],
  ['baab', 'ab'],
  ['x', 'x'],
];

const occurrences = withText({
  pageid: 7293,
  revision: 419022,
  name: 'occurrences',
  inputs: pairs,
  expected: pairs.map(([text, pattern]) =>
    pattern ? text.split(pattern).length - 1 : 0
  ),
  javascript: `function occurrences(text, word) {
  const size = ut_scalar_length(text);
  const width = ut_scalar_length(word);
  if (width === 0) {
    return 0;
  }
  let hits = 0;
  let start = 0;
  while (start + width <= size) {
    if (ut_scalar_compare(ut_scalar_slice(text, start, start + width), word) === 0) {
      hits++;
      start += width;
    } else {
      start++;
    }
  }
  return hits;
}`,
  python: `def occurrences(source, target):
    width = ut_scalar_length(target)
    if width == 0:
        return 0
    count = 0
    end = ut_scalar_length(source)
    while end >= width:
        if ut_scalar_compare(ut_scalar_slice(source, end - width, end), target) == 0:
            end -= width
            count += 1
        else:
            end -= 1
    return count`,
  go: `func occurrences(text string, needle string) int {
    span := ut_scalar_length(needle)
    if span == 0 {
        return 0
    }
    limit := ut_scalar_length(text)
    count := 0
    next := 0
    for end := span; end <= limit; end++ {
        if end - span >= next {
            if ut_scalar_compare(ut_scalar_slice(text, end - span, end), needle) == 0 {
                count++
                next = end
            }
        }
    }
    return count
}`,
  rust: `fn occurrences(source: &str, part: &str) -> i64 {
    let width = ut_scalar_length(part);
    if width == 0 {
        return 0;
    }
    let limit = ut_scalar_length(source) - width;
    let mut total = 0;
    let mut pos = 0;
    while pos <= limit {
        let mut step = 1;
        if ut_scalar_compare(&ut_scalar_slice(source, pos, pos + width), part) == 0 {
            step = width;
            total += 1;
        }
        pos += step;
    }
    return total;
}`,
});

const matches = withText({
  pageid: 5982,
  revision: 418164,
  name: ['prefix', 'contains', 'suffix'],
  inputs: pairs,
  expected: pairs.flatMap(([text, pattern]) =>
    [
      text.startsWith(pattern),
      text.includes(pattern),
      text.endsWith(pattern),
    ].map(Number)
  ),
  javascript: `function prefix(text, part) {
  const size = ut_scalar_length(part);
  if (ut_scalar_compare(ut_scalar_slice(text, 0, size), part) === 0) {
    return 1;
  }
  return 0;
}

function contains(text, part) {
  const size = ut_scalar_length(part);
  const last = ut_scalar_length(text) - size;
  for (let pos = 0; pos <= last; pos++) {
    if (ut_scalar_compare(ut_scalar_slice(text, pos, pos + size), part) === 0) {
      return 1;
    }
  }
  return 0;
}

function suffix(text, part) {
  const length = ut_scalar_length(text);
  const pos = length - ut_scalar_length(part);
  if (ut_scalar_compare(ut_scalar_slice(text, pos, length), part) === 0) {
    return 1;
  }
  return 0;
}`,
  python: `def prefix(word, piece):
    front = ut_scalar_slice(word, 0, ut_scalar_length(piece))
    if ut_scalar_compare(front, piece) == 0:
        return 1
    return 0

def contains(word, piece):
    end = ut_scalar_length(word)
    width = ut_scalar_length(piece)
    while end >= width:
        if ut_scalar_compare(ut_scalar_slice(word, end - width, end), piece) == 0:
            return 1
        end -= 1
    return 0

def suffix(word, piece):
    size = ut_scalar_length(word)
    tail = ut_scalar_slice(word, size - ut_scalar_length(piece), size)
    if ut_scalar_compare(tail, piece) == 0:
        return 1
    return 0`,
  go: `func search(text string, needle string, low int, high int) int {
    width := ut_scalar_length(needle)
    for start := low; start <= high; start++ {
        if ut_scalar_compare(needle, ut_scalar_slice(text, start, start + width)) == 0 {
            return 1
        }
    }
    return 0
}

func prefix(text string, needle string) int {
    return search(text, needle, 0, 0)
}

func contains(text string, needle string) int {
    return search(text, needle, 0, ut_scalar_length(text) - ut_scalar_length(needle))
}

func suffix(text string, needle string) int {
    offset := ut_scalar_length(text) - ut_scalar_length(needle)
    if offset < 0 {
        return 0
    }
    return search(text, needle, offset, offset)
}`,
  rust: `fn prefix(text: &str, part: &str) -> i64 {
    let width = ut_scalar_length(part);
    if ut_scalar_compare(part, &ut_scalar_slice(text, 0, width)) != 0 {
        return 0;
    }
    return 1;
}

fn contains(text: &str, part: &str) -> i64 {
    let width = ut_scalar_length(part);
    let size = ut_scalar_length(text);
    let mut start = 0;
    while start + width <= size {
        if ut_scalar_compare(part, &ut_scalar_slice(text, start, start + width)) == 0 {
            return 1;
        }
        start += 1;
    }
    return 0;
}

fn suffix(text: &str, part: &str) -> i64 {
    let end = ut_scalar_length(text);
    let begin = end - ut_scalar_length(part);
    if begin < 0 {
        return 0;
    }
    if ut_scalar_compare(part, &ut_scalar_slice(text, begin, end)) != 0 {
        return 0;
    }
    return 1;
}`,
});

const lists = [
  ['a', 'ab', 'abc'],
  [],
  ['x'],
  ['ab', 'ab', 'ab'],
  ['', 'a'],
  ['a', 'b', 'b'],
  ['a', 'c', 'b'],
  ['\ue000', '🍏'],
];
const comparison = withText({
  pageid: 10225,
  revision: 419923,
  name: ['equal', 'increasing'],
  predicates: true,
  textLists: true,
  inputs: lists.map((list) => [list]),
  expected: lists.flatMap((list) => [
    Number(new Set(list).size <= 1),
    Number(
      list.every(
        (word, i) =>
          i === 0 ||
          Buffer.compare(Buffer.from(list[i - 1]), Buffer.from(word)) < 0
      )
    ),
  ]),
  javascript: `function equal(strings) {
  for (let i = 1; i < strings.length; i++) {
    if (ut_scalar_compare(strings[i], strings[0]) !== 0) {
      return false;
    }
  }
  return true;
}

function increasing(strings) {
  for (let i = 1; i < strings.length; i++) {
    if (ut_scalar_compare(strings[i - 1], strings[i]) >= 0) {
      return false;
    }
  }
  return true;
}`,
  python: `def equal(strings):
    for pos in range(1, len(strings)):
        if strings[pos - 1] != strings[pos]:
            return False
    return True

def increasing(strings):
    index = len(strings) - 1
    while index > 0:
        if strings[index] <= strings[index - 1]:
            return False
        index -= 1
    return True`,
  go: `func equal(strings []string) bool {
    last := len(strings) - 1
    for i := 0; i < last; i++ {
        if strings[i] != strings[last] {
            return false
        }
    }
    return true
}

func increasing(strings []string) bool {
    for i := 0; i + 1 < len(strings); i++ {
        if strings[i] >= strings[i + 1] {
            return false
        }
    }
    return true
}`,
  rust: `fn equal(strings: Vec<String>) -> bool {
    let mut i = strings.len() as i64;
    while i > 1 {
        i -= 1;
        if strings[i as usize] != strings[0] {
            return false;
        }
    }
    return true;
}

fn increasing(strings: Vec<String>) -> bool {
    let size = strings.len() as i64;
    for pos in 1..size {
        if strings[pos as usize] <= strings[(pos - 1) as usize] {
            return false;
        }
    }
    return true;
}`,
});

const common = withText({
  pageid: 10522,
  revision: 417435,
  name: 'common',
  inputs: [
    ['thisisatest', 'testing123testing'],
    ['🍏af', 'w🍏az'],
    ['abc', 'xyz'],
    ['', 'test'],
    ['aaaab', 'aaaa'],
    ['abxxcd', 'cdyyab'],
  ],
  // In a tie, take the earliest match in the first string.
  expected: ['test', '🍏a', '', '', 'aaaa', 'ab'],
  javascript: `function common(a, b) {
  let best = 0;
  let start = 0;
  const left = ut_scalar_length(a);
  const right = ut_scalar_length(b);
  for (let i = 0; i < left; i++) {
    for (let j = 0; j < right; j++) {
      let n = 0;
      while (i + n < left && j + n < right && ut_scalar_compare(ut_scalar_at(a, i + n), ut_scalar_at(b, j + n)) === 0) {
        n++;
      }
      if (n > best) {
        best = n;
        start = i;
      }
    }
  }
  return ut_scalar_slice(a, start, start + best);
}`,
  python: `def common(first, second):
    size = ut_scalar_length(first)
    limit = ut_scalar_length(second)
    width = size
    while width > 0:
        for i in range(size - width + 1):
            candidate = ut_scalar_slice(first, i, i + width)
            for j in range(limit - width + 1):
                if ut_scalar_compare(candidate, ut_scalar_slice(second, j, j + width)) == 0:
                    return candidate
        width -= 1
    return ut_scalar_slice(first, 0, 0)`,
  go: `func common(text string, other string) string {
    size := ut_scalar_length(text)
    limit := ut_scalar_length(other)
    longest := 0
    offset := 0
    for i := 0; i < size; i++ {
        for j := 0; j < limit; j++ {
            width := longest + 1
            for i + width <= size && j + width <= limit && ut_scalar_compare(ut_scalar_slice(text, i, i + width), ut_scalar_slice(other, j, j + width)) == 0 {
                longest = width
                offset = i
                width++
            }
        }
    }
    return ut_scalar_slice(text, offset, offset + longest)
}`,
  rust: `fn common(left: &str, right: &str) -> String {
    let n = ut_scalar_length(left);
    let m = ut_scalar_length(right);
    let mut length = 0;
    let mut end = 0;
    for i in 1..n + 1 {
        for j in 1..m + 1 {
            let mut k = 0;
            while k < i && k < j && ut_scalar_compare(&ut_scalar_at(left, i - k - 1), &ut_scalar_at(right, j - k - 1)) == 0 {
                k += 1;
            }
            if k > length {
                length = k;
                end = i;
            }
        }
    }
    return ut_scalar_slice(left, end - length, end);
}`,
});
const unique = withText({
  pageid: 13641,
  revision: 420720,
  name: 'unique',
  inputs: [
    'abcabcbb',
    'bbbbb',
    'pwwkew',
    'abba',
    '',
    'a🍏b🍏cd',
    'dvdf',
    'a Aa',
  ].map((s) => [s]),
  expected: ['abc', 'b', 'wke', 'ab', '', 'b🍏cd', 'vdf', 'a A'],
  javascript: `function unique(text) {
  let left = 0;
  let start = 0;
  let best = 0;
  const size = ut_scalar_length(text);
  for (let right = 0; right < size; right++) {
    let pos = left;
    while (pos < right) {
      if (ut_scalar_compare(ut_scalar_at(text, pos), ut_scalar_at(text, right)) === 0) {
        left = pos + 1;
      }
      pos++;
    }
    const length = right - left + 1;
    if (length > best) {
      best = length;
      start = left;
    }
  }
  return ut_scalar_slice(text, start, start + best);
}`,
  python: `def unique(word):
    size = ut_scalar_length(word)
    longest = 0
    start = 0
    for i in range(size):
        end = i
        valid = 1
        while end < size and valid == 1:
            for j in range(i, end):
                if ut_scalar_compare(ut_scalar_at(word, j), ut_scalar_at(word, end)) == 0:
                    valid = 0
            if valid == 1:
                end += 1
        if end - i > longest:
            start = i
            longest = end - i
    return ut_scalar_slice(word, start, start + longest)`,
  go: `func unique(text string) string {
    length := ut_scalar_length(text)
    lower := length
    upper := length
    stop := length
    pos := length
    for pos > 0 {
        pos--
        test := pos + 1
        for test < stop && ut_scalar_compare(ut_scalar_at(text, pos), ut_scalar_at(text, test)) != 0 {
            test++
        }
        stop = test
        if stop - pos >= upper - lower {
            lower = pos
            upper = stop
        }
    }
    return ut_scalar_slice(text, lower, upper)
}`,
  rust: `fn unique(word: &str) -> String {
    let size = ut_scalar_length(word);
    let mut best = 0;
    let mut finish = 0;
    let mut width = 0;
    for end in 0..size {
        let mut count = 0;
        while count < width && ut_scalar_compare(&ut_scalar_at(word, end - count - 1), &ut_scalar_at(word, end)) != 0 {
            count += 1;
        }
        width = count + 1;
        if width > best {
            finish = end + 1;
            best = width;
        }
    }
    return ut_scalar_slice(word, finish - best, finish);
}`,
});
const strip = withText({
  pageid: 7241,
  revision: 418119,
  name: 'stripchars',
  inputs: [
    ['She was a soul stripper. She took my heart!', 'aei'],
    ['aaab', 'aa'],
    ['a🌿b🍏', '🌿🍏'],
    ['abc', ''],
    ['', 'xyz'],
    ['abcd', 'dcba'],
  ],
  expected: ['Sh ws  soul strppr. Sh took my hrt!', 'b', 'ab', 'abc', '', ''],
  javascript: `function stripchars(text, excluded) {
  let result = "";
  const size = ut_scalar_length(text);
  const count = ut_scalar_length(excluded);
  for (let i = 0; i < size; i++) {
    const letter = ut_scalar_at(text, i);
    let keep = 1;
    for (let j = 0; j < count; j++) {
      if (ut_scalar_compare(letter, ut_scalar_at(excluded, j)) === 0) {
        keep = 0;
      }
    }
    if (keep === 1) {
      result += letter;
    }
  }
  return result;
}`,
  python: `def stripchars(word, remove):
    output = ""
    for i in range(ut_scalar_length(word)):
        letter = ut_scalar_at(word, i)
        left = ut_scalar_length(remove)
        while left > 0 and ut_scalar_compare(letter, ut_scalar_at(remove, left - 1)) != 0:
            left -= 1
        if left == 0:
            output += letter
    return output`,
  go: `func stripchars(source string, mask string) string {
    result := ""
    width := ut_scalar_length(mask)
    size := ut_scalar_length(source)
    for pos := 0; pos < size; pos++ {
        value := ut_scalar_at(source, pos)
        index := 0
        for index < width && ut_scalar_compare(ut_scalar_at(mask, index), value) != 0 {
            index++
        }
        if index == width {
            result += value
        }
    }
    return result
}`,
  rust: `fn stripchars(text: &str, chars: &str) -> String {
    let mut output = String::new();
    let size = ut_scalar_length(text);
    let count = ut_scalar_length(chars);
    for pos in 0..size {
        let c = ut_scalar_at(text, pos);
        let mut matches = 0;
        for index in 0..count {
            if ut_scalar_compare(&c, &ut_scalar_at(chars, index)) == 0 {
                matches += 1;
            }
        }
        if matches == 0 {
            output.push_str(&c);
        }
    }
    return output;
}`,
});
export const strings = [
  occurrences,
  matches,
  comparison,
  common,
  unique,
  strip,
];
