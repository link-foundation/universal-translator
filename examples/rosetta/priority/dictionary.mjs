import { wordSearch } from './word-search.mjs';
import { anadromes } from './anadromes.mjs';
import { spellingRule, spellingFixture } from './spelling-rule.mjs';
import { wheel } from './word-wheel.mjs';
import { ladder } from './word-ladder.mjs';
import { anagramTasks } from './word-anagrams.mjs';
import { relatedWords } from './related-words.mjs';
import { orderedResults } from './dictionary-order.mjs';
import { incremental, incrementalFixture } from './incremental-letters.mjs';
import { lookups, lookupSources } from './dictionary-lookups.mjs';
import { withText } from './strings.mjs';

// Input is a stream of nonempty unixdict entries, one per line. A score of
// one selects the word. Keep one word in memory and preserve dictionary order.
const abc = {
  pageid: 13291,
  revision: 420242,
  count: 55,
  select: (word) => /^[^bc]*a[^c]*b.*c/u.test(word),
  words: [
    'ab',
    'bac',
    'acbc',
    'cbabc',
    'abbac',
    'cabc',
    'abc',
    'aback',
    'zabzc',
    'bbabc',
  ],
  javascript: `function accepts(word) {
  let phase = 0;
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const letter = ut_scalar_at(word, i);
    if (letter === "a" && phase === 0) {
      phase = 1;
    } else if (letter === "b") {
      if (phase === 0) {
        return 0;
      }
      phase = 2;
    } else if (letter === "c") {
      if (phase === 2) {
        return 1;
      }
      return 0;
    }
  }
  return 0;
}`,
  python: `def accepts(word):
    size = ut_scalar_length(word)
    first = size
    second = size
    third = size
    for i in range(size - 1, -1, -1):
        letter = ut_scalar_at(word, i)
        if letter == "c":
            third = i
        elif letter == "a":
            first = i
        elif letter == "b":
            second = i
    if first < second and second < third and third < size:
        return 1
    return 0`,
  go: `func accepts(word string) int {
    seenA := 0
    seenB := 0
    for i := 0; i < ut_scalar_length(word); i++ {
        ch := ut_scalar_at(word, i)
        if ch == "a" {
            seenA = 1
        } else if ch == "b" {
            if seenA == 0 {
                return 0
            }
            seenB = 1
        } else if ch == "c" {
            return seenB
        }
    }
    return 0
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let mut a = -1;
    let mut b = -1;
    let mut c = -1;
    let mut i = 0;
    while i < ut_scalar_length(word) {
        let ch = ut_scalar_at(word, i);
        if a == -1 && ch == "a" {
            a = i;
        }
        if b == -1 && ch == "b" {
            b = i;
        }
        if c == -1 && ch == "c" {
            c = i;
        }
        i += 1;
    }
    if a >= 0 && b > a && c > b {
        return 1;
    }
    return 0;
}`,
};

const substring = {
  pageid: 13296,
  revision: 416121,
  count: 32,
  select: (word) => word.length > 11 && word.includes('the'),
  words: [
    'the',
    'theabcdefgh',
    'abcdefghithe',
    'theabcdefghi',
    'abcthedefghi',
    'abcthedefgh',
    'abcdefghijkl',
    'thethethethe',
  ],
  javascript: `function accepts(word) {
  const size = ut_scalar_length(word);
  if (size > 11) {
    for (let i = 0; i <= size - 3; i++) {
      if (ut_scalar_slice(word, i, i + 3) === "the") {
        return 1;
      }
    }
  }
  return 0;
}`,
  python: `def accepts(word):
    size = ut_scalar_length(word)
    if size < 12:
        return 0
    for end in range(size, 2, -1):
        if ut_scalar_slice(word, end - 3, end) == "the":
            return 1
    return 0`,
  go: `func accepts(word string) int {
    n := ut_scalar_length(word)
    if n <= 11 {
        return 0
    }
    for i := 1; i < n - 1; i++ {
        if ut_scalar_at(word, i) == "h" && ut_scalar_at(word, i - 1) == "t" && ut_scalar_at(word, i + 1) == "e" {
            return 1
        }
    }
    return 0
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let length = ut_scalar_length(word);
    let mut i = 2;
    while length >= 12 && i < length {
        if ut_scalar_at(word, i) == "e" && ut_scalar_slice(word, i - 2, i) == "th" {
            return 1;
        }
        i += 1;
    }
    return 0;
}`,
};

const ends = {
  pageid: 13399,
  revision: 420661,
  count: 8,
  select: (word) => /^(.{3}).*\1$/u.test(word),
  words: [
    'aa',
    'abc',
    'aaaaa',
    'abcabc',
    'abcdefabc',
    'hotshot',
    'abcdefab',
    'ababab',
    'aaaaaa',
  ],
  javascript: `function accepts(word) {
  const n = ut_scalar_length(word);
  if (n >= 6 && ut_scalar_slice(word, 0, 3) === ut_scalar_slice(word, n - 3, n)) {
    return 1;
  }
  return 0;
}`,
  python: `def accepts(word):
    offset = ut_scalar_length(word) - 3
    if offset < 3:
        return 0
    for index in range(3):
        if ut_scalar_at(word, index) != ut_scalar_at(word, index + offset):
            return 0
    return 1`,
  go: `func accepts(word string) int {
    width := ut_scalar_length(word)
    if width <= 5 {
        return 0
    }
    start := ut_scalar_slice(word, 0, 3)
    end := ut_scalar_slice(word, width - 3, width)
    if start == end {
        return 1
    }
    return 0
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let size = ut_scalar_length(word);
    if size < 6 {
        return 0;
    }
    let mut i = 3;
    while i > 0 {
        if ut_scalar_at(word, size - i) != ut_scalar_at(word, 3 - i) {
            return 0;
        }
        i -= 1;
    }
    return 1;
}`,
};
const onlyE = {
  pageid: 13394,
  revision: 420704,
  count: 16,
  select: (word) =>
    !/[aiou]/u.test(word) && (word.match(/e/gu) ?? []).length > 3,
  words: [
    'eee',
    'eeee',
    'eeeee',
    'eeeea',
    'ueeee',
    'eeiiee',
    'eleemosynary',
    'belvedere',
    'everywhere',
    'erlenmeyer',
    'evergreen',
  ],
  javascript: `function accepts(word) {
  let total = 0;
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const ch = ut_scalar_at(word, i);
    if (ch === "e") {
      total++;
    } else if (ch === "a" || ch === "i" || ch === "o" || ch === "u") {
      return 0;
    }
  }
  if (total > 3) {
    return 1;
  }
  return 0;
}`,
  python: `def accepts(word):
    need = 4
    i = ut_scalar_length(word)
    while i > 0:
        i -= 1
        letter = ut_scalar_at(word, i)
        if letter == "a" or letter == "i" or letter == "o" or letter == "u":
            return 0
        if letter == "e":
            need -= 1
    if need <= 0:
        return 1
    return 0`,
  go: `func accepts(word string) int {
    valid := 1
    count := 0
    for i := 0; i < ut_scalar_length(word); i++ {
        c := ut_scalar_at(word, i)
        if c == "e" {
            count++
        }
        if c == "u" || c == "o" || c == "a" || c == "i" {
            valid = 0
        }
    }
    if count < 4 {
        return 0
    }
    return valid
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let mut found = 0;
    let mut position = 0;
    while position < ut_scalar_length(word) {
        let c = ut_scalar_at(word, position);
        if c == "e" {
            found += 1;
        } else if c == "i" || c == "o" || c == "u" || c == "a" {
            return 0;
        }
        position += 1;
    }
    if found >= 4 {
        return 1;
    }
    return 0;
}`,
};

const alternate = {
  pageid: 13339,
  revision: 420705,
  count: 67,
  select: (word) => word.length > 9 && !/[aeiou]{2}|[^aeiou]{2}/u.test(word),
  words: [
    'ababababa',
    'ababababab',
    'bababababa',
    'baababababa',
    'abababababb',
    'bacidofugu',
    'bimolecular',
    'aboriginal',
    'capacitate',
    'wavywavywa',
  ],
  javascript: `function accepts(word) {
  if (ut_scalar_length(word) < 10) {
    return 0;
  }
  let previous = -1;
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const ch = ut_scalar_at(word, i);
    let kind = 0;
    if (ch === "a" || ch === "e" || ch === "i" || ch === "o" || ch === "u") {
      kind = 1;
    }
    if (kind === previous) {
      return 0;
    }
    previous = kind;
  }
  return 1;
}`,
  python: `def accepts(word):
    size = ut_scalar_length(word)
    if size <= 9:
        return 0
    nextType = -1
    for i in range(size - 1, -1, -1):
        letter = ut_scalar_at(word, i)
        vowel = 0
        if letter == "u" or letter == "o" or letter == "i" or letter == "e" or letter == "a":
            vowel = 1
        if nextType != -1 and nextType != vowel:
            return 0
        nextType = 1 - vowel
    return 1`,
  go: `func accepts(word string) int {
    n := ut_scalar_length(word)
    if n < 10 {
        return 0
    }
    parity := 0
    for index := 0; index < n; index++ {
        c := ut_scalar_at(word, index)
        category := 0
        if c == "a" || c == "e" || c == "i" || c == "o" || c == "u" {
            category = 1
        }
        if index == 0 {
            parity = category
        }
        if (index + category) % 2 != parity {
            return 0
        }
    }
    return 1
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let mut position = ut_scalar_length(word);
    if position < 10 {
        return 0;
    }
    let mut last = -1;
    while position > 0 {
        position -= 1;
        let item = ut_scalar_at(word, position);
        let mut current = 0;
        if item == "a" || item == "e" || item == "i" || item == "o" || item == "u" {
            current = 1;
        }
        if current == last {
            return 0;
        }
        last = current;
    }
    return 1;
}`,
};

const allVowels = {
  pageid: 13412,
  revision: 420703,
  count: 25,
  select: (word) =>
    word.length > 10 &&
    Array.from(word.replace(/[^aeiou]/gu, ''))
      .sort()
      .join('') === 'aeiou',
  words: [
    'aeiou',
    'aeioubcdfg',
    'aeioubcdfgh',
    'uoieabcdfgh',
    'aaioubcdfgh',
    'aeioubcdfgha',
    'aeiobcdfghj',
    'ambidextrous',
    'communicate',
    'countervail',
  ],
  javascript: `function accepts(word) {
  if (ut_scalar_length(word) <= 10) {
    return 0;
  }
  for (let i = 0; i < 5; i++) {
    const vowel = ut_scalar_at("aeiou", i);
    let count = 0;
    for (let j = 0; j < ut_scalar_length(word); j++) {
      if (ut_scalar_at(word, j) === vowel) {
        count++;
      }
    }
    if (count !== 1) {
      return 0;
    }
  }
  return 1;
}`,
  python: `def accepts(word):
    width = ut_scalar_length(word)
    if width < 11:
        return 0
    totals = [0, 0, 0, 0, 0]
    for index in range(width):
        ch = ut_scalar_at(word, index)
        for k in range(5):
            if ch == ut_scalar_at("aeiou", k):
                totals[k] += 1
    for slot in range(5):
        if totals[slot] != 1:
            return 0
    return 1`,
  go: `func accepts(word string) int {
    n := ut_scalar_length(word)
    if n < 11 {
        return 0
    }
    a := 0
    e := 0
    i := 0
    o := 0
    u := 0
    for j := 0; j < n; j++ {
        item := ut_scalar_at(word, j)
        if item == "a" {
            a++
        } else if item == "e" {
            e++
        } else if item == "i" {
            i++
        } else if item == "o" {
            o++
        } else if item == "u" {
            u++
        }
    }
    if a == 1 && e == 1 && i == 1 && o == 1 && u == 1 {
        return 1
    }
    return 0
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let length = ut_scalar_length(word);
    if length <= 10 {
        return 0;
    }
    let mut v = 5;
    while v > 0 {
        v -= 1;
        let mut pos = length;
        let mut found = 0;
        while pos > 0 {
            pos -= 1;
            if ut_scalar_at(word, pos) == ut_scalar_at("uoiea", v) {
                if found == 1 {
                    return 0;
                }
                found = 1;
            }
        }
        if found == 0 {
            return 0;
        }
    }
    return 1;
}`,
};

const ordered = {
  pageid: 6175,
  revision: 418502,
  count: 16,
  score: (word) => ([...word].sort().join('') === word ? word.length : 0),
  words: [
    'ab',
    'dirt',
    'abbey',
    'abbott',
    'abbota',
    'floppy',
    'almost',
    'a',
    'abc',
  ],
  javascript: `function rank(word) {
  const size = ut_scalar_length(word);
  for (let i = 1; i < size; i++) {
    if (ut_scalar_compare(ut_scalar_at(word, i - 1), ut_scalar_at(word, i)) > 0) {
      return 0;
    }
  }
  return size;
}`,
  python: `def rank(word):
    n = ut_scalar_length(word)
    for i in range(n - 1, 0, -1):
        if ut_scalar_compare(ut_scalar_at(word, i), ut_scalar_at(word, i - 1)) < 0:
            return 0
    return n`,
  go: `func rank(word string) int {
    previous := ""
    width := ut_scalar_length(word)
    for i := 0; i < width; i++ {
        current := ut_scalar_at(word, i)
        if ut_scalar_compare(current, previous) < 0 {
            return 0
        }
        previous = current
    }
    return width
}`,
  rust: `fn rank(word: &str) -> i64 {
    let n = ut_scalar_length(word);
    let mut end = n;
    while end > 1 {
        end -= 1;
        let right = ut_scalar_at(word, end);
        let left = ut_scalar_at(word, end - 1);
        if ut_scalar_compare(&left, &right) > 0 {
            return 0;
        }
    }
    return n;
}`,
};

const consonants = {
  pageid: 13411,
  revision: 420660,
  count: 1,
  score(word) {
    const letters = word.replace(/[aeiou]/gu, '');
    return word.length > 10 && new Set(letters).size === letters.length
      ? letters.length
      : 0;
  },
  words: [
    'bcdfghjklm',
    'abcdefghijk',
    'bcdfghjklma',
    'bcdfghjklmm',
    'acdfghjklmb',
    'comprehensible',
    'onomatopoeia',
    'aeiouaeioua',
  ],
  javascript: `function rank(word) {
  const size = ut_scalar_length(word);
  if (size <= 10) {
    return 0;
  }
  let total = 0;
  for (let i = 0; i < size; i++) {
    const letter = ut_scalar_at(word, i);
    if (letter !== "a" && letter !== "e" && letter !== "i" && letter !== "o" && letter !== "u") {
      for (let j = 0; j < i; j++) {
        if (ut_scalar_at(word, j) === letter) {
          return 0;
        }
      }
      total++;
    }
  }
  return total;
}`,
  python: `def rank(word):
    width = ut_scalar_length(word)
    if width < 11:
        return 0
    total = width
    for i in range(width):
        ch = ut_scalar_at(word, i)
        if ch == "a" or ch == "e" or ch == "i" or ch == "o" or ch == "u":
            total -= 1
        else:
            for j in range(i + 1, width):
                if ut_scalar_at(word, j) == ch:
                    return 0
    return total`,
  go: `func rank(word string) int {
    size := ut_scalar_length(word)
    if size < 11 {
        return 0
    }
    result := 0
    for i := 0; i < 21; i++ {
        letter := ut_scalar_at("bcdfghjklmnpqrstvwxyz", i)
        hits := 0
        for j := 0; j < size; j++ {
            if ut_scalar_at(word, j) == letter {
                hits++
            }
        }
        if hits > 1 {
            return 0
        }
        result += hits
    }
    return result
}`,
  rust: `fn rank(word: &str) -> i64 {
    let mut end = ut_scalar_length(word);
    if end <= 10 {
        return 0;
    }
    let mut count = 0;
    while end > 0 {
        end -= 1;
        let c = ut_scalar_at(word, end);
        if c != "u" && c != "o" && c != "i" && c != "e" && c != "a" {
            let mut j = end;
            while j > 0 {
                j -= 1;
                if c == ut_scalar_at(word, j) {
                    return 0;
                }
            }
            count += 1;
        }
    }
    return count;
}`,
};
// Retain the current winners only. Discard earlier ties at a new maximum.
function rankedSources(task) {
  const { javascript, python, go, rust } = withText({ ...task });
  return {
    source: `import { readLine } from './common-library.mjs';

${javascript}

let best = 0;
let output = "";
let entry = readLine();
while (entry !== "") {
  const score = rank(entry);
  if (score > best) {
    best = score;
    output = "";
  }
  if (score === best && score > 0) {
    output = \`\${output}\${entry}\\n\`;
  }
  entry = readLine();
}
process.stdout.write(output);
`,
    sources: {
      python: `from common_library import read_line

${python}

best = 1
matches = ""
entry = read_line()
while entry != "":
    size = rank(entry)
    if size >= best:
        if size > best:
            matches = ""
            best = size
        matches = f"{matches}{entry}\\n"
    entry = read_line()
print(matches, end="")
`,
      go: `package main

import "fmt"

${go}

func main() {
    line := utReadLine()
    longest := 1
    found := ""
    for line != "" {
        result := rank(line)
        if result > longest {
            longest = result
            found = fmt.Sprintf("%s\\n", line)
        } else if result == longest {
            found = fmt.Sprintf("%s%s\\n", found, line)
        }
        line = utReadLine()
    }
    fmt.Print(found)
}
`,
      rust: `mod common_library;
use common_library::read_line;

${rust}

fn main() {
    let mut line = read_line();
    let mut best = 0;
    let mut output = String::new();
    while line != "" {
        let score = rank(&line);
        if score > 0 {
            if score > best {
                output = String::new();
                best = score;
            }
            if score == best {
                output = format!("{}{}\\n", output, line);
            }
        }
        line = read_line();
    }
    print!("{}", output);
}
`,
    },
  };
}

export const dictionaries = [
  ordered,
  consonants,
  abc,
  substring,
  ends,
  alternate,
  onlyE,
  allVowels,
  ...lookups,
  ...orderedResults,
  ...relatedWords,
  ...anagramTasks,
  ladder,
  wordSearch,
  wheel,
  anadromes,
  incremental,
  spellingRule,
];

// Separate primary files so the largest list has its own native job.
export function dictionaryTasks(file) {
  return dictionaries.filter((task) => (task.file ?? 'unixdict.txt') === file);
}

export function dictionaryRun(task, contents) {
  const entries = contents.split(/\r?\n/u).filter(Boolean);
  if (task.matches) {
    return {
      files: { [task.file ?? 'unixdict.txt']: contents, ...task.files },
      stdout: task
        .matches(entries)
        .map((row) => `${row}\n`)
        .join(''),
    };
  }
  const score = task.score ?? ((word) => Number(task.select(word)));
  const best = entries.reduce((high, word) => Math.max(high, score(word)), 1);
  const words = entries.filter((word) => score(word) === best);
  return {
    stdinFile: 'unixdict.txt',
    files: { 'unixdict.txt': contents },
    stdout: words.map((word) => `${word}\n`).join(''),
  };
}

function filteredSources(task) {
  const { javascript, python, go, rust } = withText({ ...task });
  return {
    source: `import { readLine } from './common-library.mjs';

${javascript}

let entry = readLine();
while (entry !== "") {
  if (accepts(entry) === 1) {
    console.log(entry);
  }
  entry = readLine();
}
`,
    sources: {
      python: `from common_library import read_line

${python}

entry = read_line()
while entry != "":
    if accepts(entry) == 1:
        print(entry)
    entry = read_line()
`,
      go: `package main

import "fmt"

${go}

func main() {
    line := utReadLine()
    for line != "" {
        if accepts(line) == 1 {
            fmt.Println(line)
        }
        line = utReadLine()
    }
}
`,
      rust: `mod common_library;
use common_library::read_line;

${rust}

fn main() {
    let mut line = read_line();
    while line != "" {
        if accepts(&line) == 1 {
            println!("{}", line);
        }
        line = read_line();
    }
}
`,
    },
  };
}

export function dictionaryFixture(task) {
  if (task === spellingRule) {
    return spellingFixture();
  }
  if (task === incremental) {
    return incrementalFixture();
  }
  if (task.matches) {
    const byWord = (a, b) =>
      a.toLowerCase() < b.toLowerCase()
        ? -1
        : Number(a.toLowerCase() > b.toLowerCase());
    const ordered = (words) =>
      task.unsorted ? words : [...words].sort(byWord);
    return {
      revision: task.revision,
      scope: 'priority',
      ...lookupSources(task),
      runs: [
        dictionaryRun(task, ''),
        dictionaryRun(task, ordered(task.words).join('\n')),
        dictionaryRun(task, `${ordered(task.more).join('\r\n')}\r\n`),
      ],
    };
  }
  return {
    revision: task.revision,
    scope: 'priority',
    ...(task.score ? rankedSources(task) : filteredSources(task)),
    runs: [
      dictionaryRun(task, ''),
      dictionaryRun(task, task.words.join('\n')),
      dictionaryRun(task, `${[...task.words].reverse().join('\r\n')}\r\n`),
    ],
  };
}
