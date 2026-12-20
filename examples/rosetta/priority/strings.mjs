import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };

// The four independently written algorithms use the repository's verified
// scalar primitives. Include only the ones each source calls.
const operations = {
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

export const strings = [occurrences, matches, comparison];
