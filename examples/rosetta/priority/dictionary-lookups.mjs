import { withText } from './strings.mjs';

// The pinned file is sorted. Search in place, keeping the array local to main
// so a target with value parameters never copies it once per candidate.
function indent(text, spaces) {
  return text.replace(/^/gmu, ' '.repeat(spaces));
}

function lookup(key, print) {
  return {
    javascript: `let ${key}Low = 0;
let ${key}High = size;
while (${key}Low < ${key}High) {
  const ${key}Mid = Math.trunc((${key}Low + ${key}High) / 2);
  if (ut_scalar_compare(words[${key}Mid], ${key}) < 0) {
    ${key}Low = ${key}Mid + 1;
  } else {
    ${key}High = ${key}Mid;
  }
}
if (${key}Low < size && ut_scalar_compare(words[${key}Low], ${key}) === 0) {
${indent(print.javascript, 2)}
}`,
    python: `${key}_first = 0
${key}_last = size - 1
while ${key}_first <= ${key}_last:
    ${key}_mid = (${key}_first + ${key}_last) // 2
    ${key}_cmp = ut_scalar_compare(${key}, words[${key}_mid])
    if ${key}_cmp == 0:
${indent(print.python, 8)}
        ${key}_first = size
    elif ${key}_cmp < 0:
        ${key}_last = ${key}_mid - 1
    else:
        ${key}_first = ${key}_mid + 1`,
    go: `${key}Start := 0
${key}End := size
for ${key}Start < ${key}End {
    ${key}Pos := ${key}Start + (${key}End - ${key}Start) / 2
    ${key}Order := ut_scalar_compare(words[${key}Pos], ${key})
    if ${key}Order == 0 {
${indent(print.go, 8)}
        ${key}End = ${key}Start
    } else if ${key}Order < 0 {
        ${key}Start = ${key}Pos + 1
    } else {
        ${key}End = ${key}Pos
    }
}`,
    rust: `let mut ${key}_lo = 0;
let mut ${key}_hi = size;
while ${key}_lo < ${key}_hi {
    let ${key}_at = (${key}_hi + ${key}_lo) / 2;
    if ut_scalar_compare(&${key}, &words[${key}_at as usize]) < 0 {
        ${key}_hi = ${key}_at;
    } else {
        ${key}_lo = ${key}_at + 1;
    }
}
if ${key}_lo > 0 && ut_scalar_compare(&words[(${key}_lo - 1) as usize], &${key}) == 0 {
${indent(print.rust, 4)}
}`,
  };
}

const showPair = lookup('candidate', {
  javascript: 'console.log(`${word} ${candidate}`);',
  python: 'print(f"{word} {candidate}")',
  go: 'fmt.Printf("%s %s\\n", word, candidate)',
  rust: 'println!("{} {}", word, candidate);',
});
const showParts = lookup(
  'first',
  lookup('second', {
    javascript: 'console.log(`${word} ${first} ${second}`);',
    python: 'print(f"{word} {first} {second}")',
    go: 'fmt.Printf("%s %s %s\\n", word, first, second)',
    rust: 'println!("{} {} {}", word, first, second);',
  })
);
const showWord = lookup('candidate', {
  javascript: 'console.log(candidate);',
  python: 'print(candidate)',
  go: 'fmt.Println(candidate)',
  rust: 'println!("{}", candidate);',
});

const alternades = {
  pageid: 13269,
  revision: 420636,
  count: 58,
  words: [
    'abet',
    'accost',
    'acs',
    'ambient',
    'bad',
    'board',
    'cot',
    'lug',
    'lounge',
    'min',
    'one',
    'or',
  ],
  more: [
    'ab',
    'abc',
    'abcdef',
    'ace',
    'bdf',
    'abcdeff',
    'acef',
    'abcdefg',
    'xyz',
  ],
  matches(entries) {
    const dictionary = new Set(entries);
    return entries.flatMap((word) => {
      const first = word.replace(/(.)./gu, '$1');
      const second = word.replace(/.(.)|.$/gu, '$1');
      return word.length >= 6 && dictionary.has(first) && dictionary.has(second)
        ? [`${word} ${first} ${second}`]
        : [];
    });
  },
  javascript: `for (let r = 0; r < size; r++) {
  const word = words[r];
  if (ut_scalar_length(word) >= 6) {
    let first = "";
    let second = "";
    for (let i = 0; i < ut_scalar_length(word); i++) {
      if (i % 2 === 0) {
        first += ut_scalar_at(word, i);
      } else {
        second += ut_scalar_at(word, i);
      }
    }
${indent(showParts.javascript, 4)}
  }
}`,
  python: `for r in range(size):
    word = words[r]
    length = ut_scalar_length(word)
    if length > 5:
        first = ""
        second = ""
        i = 0
        while i < length:
            first += ut_scalar_at(word, i)
            if i + 1 < length:
                second += ut_scalar_at(word, i + 1)
            i += 2
${indent(showParts.python, 8)}`,
  go: `for r := 0; r < size; r++ {
    word := words[r]
    width := ut_scalar_length(word)
    if width >= 6 {
        first := ""
        second := ""
        for j := 0; j < width / 2; j++ {
            first += ut_scalar_at(word, j * 2)
            second += ut_scalar_at(word, j * 2 + 1)
        }
        if width % 2 == 1 {
            first += ut_scalar_at(word, width - 1)
        }
${indent(showParts.go, 8)}
    }
}`,
  rust: `for r in 0..size {
    let word = words[r as usize].clone();
    let n = ut_scalar_length(&word);
    if n > 5 {
        let mut first = String::new();
        let mut second = String::new();
        for j in 0..((n + 1) / 2) {
            first.push_str(&ut_scalar_at(&word, 2 * j));
        }
        for k in 0..(n / 2) {
            second.push_str(&ut_scalar_at(&word, 2 * k + 1));
        }
${indent(showParts.rust, 8)}
    }
}`,
};

const odd = {
  pageid: 13292,
  revision: 420740,
  count: 14,
  words: [
    'barbarian',
    'brain',
    'childbear',
    'cider',
    'salvation',
    'siltation',
    'slain',
    'abcdefgh',
    'aceg',
  ],
  more: ['abcde', 'axbxcxdxe', 'axbxcxdxex', 'xbcde', 'xaxbxcxdxe'],
  matches(entries) {
    const dictionary = new Set(entries);
    return entries.flatMap((word) => {
      const part = [...word].filter((_, i) => i % 2 === 0).join('');
      return part.length > 4 && dictionary.has(part) ? [`${word} ${part}`] : [];
    });
  },
  javascript: `for (let r = 0; r < size; r++) {
  const word = words[r];
  if (ut_scalar_length(word) >= 9) {
    let candidate = "";
    let i = 0;
    while (i < ut_scalar_length(word)) {
      candidate += ut_scalar_at(word, i);
      i += 2;
    }
${indent(showPair.javascript, 4)}
  }
}`,
  python: `for r in range(size):
    word = words[r]
    candidate = ""
    for i in range(ut_scalar_length(word)):
        if i % 2 == 0:
            candidate += ut_scalar_at(word, i)
    if ut_scalar_length(candidate) > 4:
${indent(showPair.python, 8)}`,
  go: `for r := 0; r < size; r++ {
    word := words[r]
    count := (ut_scalar_length(word) + 1) / 2
    if count > 4 {
        candidate := ""
        for j := 0; j < count; j++ {
            candidate += ut_scalar_at(word, 2 * j)
        }
${indent(showPair.go, 8)}
    }
}`,
  rust: `for r in 0..size {
    let word = words[r as usize].clone();
    let n = ut_scalar_length(&word);
    if n > 8 {
        let mut candidate = String::new();
        for i in 0..n {
            if i % 2 == 0 {
                candidate.push_str(&ut_scalar_at(&word, i));
            }
        }
${indent(showPair.rust, 8)}
    }
}`,
};

const replaceE = {
  pageid: 13402,
  revision: 420641,
  count: 26,
  words: [
    'analyses',
    'analysis',
    'bellow',
    'billow',
    'hells',
    'hills',
    'minds',
    'welles',
    'willis',
  ],
  more: ['abcdef', 'abcdif', 'eeeeee', 'ieeeee', 'iiiiii', 'really', 'rially'],
  matches(entries) {
    const dictionary = new Set(entries);
    return entries.flatMap((word) => {
      const changed = word.replaceAll('e', 'i');
      return word.length > 5 && changed !== word && dictionary.has(changed)
        ? [`${word} ${changed}`]
        : [];
    });
  },
  javascript: `for (let r = 0; r < size; r++) {
  const word = words[r];
  if (ut_scalar_length(word) > 5) {
    let candidate = "";
    for (let i = 0; i < ut_scalar_length(word); i++) {
      const ch = ut_scalar_at(word, i);
      if (ch === "e") {
        candidate += "i";
      } else {
        candidate += ch;
      }
    }
    if (candidate !== word) {
${indent(showPair.javascript, 6)}
    }
  }
}`,
  python: `for r in range(size):
    word = words[r]
    n = ut_scalar_length(word)
    if n >= 6:
        changed = 0
        candidate = ""
        for i in range(n):
            ch = ut_scalar_at(word, i)
            if ch == "e":
                ch = "i"
                changed += 1
            candidate += ch
        if changed > 0:
${indent(showPair.python, 12)}`,
  go: `for r := 0; r < size; r++ {
    word := words[r]
    candidate := ""
    for i := 0; i < ut_scalar_length(word); i++ {
        letter := ut_scalar_at(word, i)
        if letter != "e" {
            candidate += letter
        } else {
            candidate += "i"
        }
    }
    if ut_scalar_length(candidate) > 5 && word != candidate {
${indent(showPair.go, 8)}
    }
}`,
  rust: `for r in 0..size {
    let word = words[r as usize].clone();
    let width = ut_scalar_length(&word);
    if width >= 6 {
        let mut candidate = String::new();
        for i in 0..width {
            let letter = ut_scalar_at(&word, i);
            if letter == "e" {
                candidate.push_str("i");
            } else {
                candidate.push_str(&letter);
            }
        }
        if ut_scalar_compare(&word, &candidate) != 0 {
${indent(showPair.rust, 12)}
        }
    }
}`,
};

// Index eligible entries once. Preserve the original order of both the
// windows and the pairs without making copies of the input strings.
function indexed(width, body) {
  return {
    javascript: `const rows = new Array(size).fill(0);
let count = 0;
for (let i = 0; i < size; i++) {
  if (ut_scalar_length(words[i]) >= ${width}) {
    rows[count] = i;
    count++;
  }
}
${body.javascript}`,
    python: `indices = [0] * size
length = 0
for position in range(size):
    if ut_scalar_length(words[position]) > ${width - 1}:
        indices[length] = position
        length += 1
${body.python}`,
    go: `selected := make([]int, size)
n := 0
for k := 0; k < size; k++ {
    if ut_scalar_length(words[k]) >= ${width} {
        selected[n] = k
        n++
    }
}
${body.go}`,
    rust: `let mut rows = vec![0; size as usize];
let mut count = 0;
for r in 0..size {
    if ut_scalar_length(&words[r as usize]) > ${width - 1} {
        rows[count as usize] = r;
        count += 1;
    }
}
${body.rust}`,
  };
}

const neighbours = {
  pageid: 13385,
  revision: 420782,
  count: 31,
  words: [
    'appendices',
    'apperception',
    'appertain',
    'apple',
    'applejack',
    'appliance',
    'applicable',
    'applicant',
    'applicate',
    'application',
    'appointee',
    'apportion',
  ],
  more: [
    'aaaaaaaaa',
    'abaaaaaaa',
    'acdaaaaaa',
    'adaeaaaaa',
    'aeaaiaaaa',
    'afaaamaaa',
    'agaaaaxaa',
    'ahaaaaaya',
    'aiaaaaaaz',
    'abdeimxyz',
  ],
  matches(entries) {
    const long = entries.filter((word) => word.length >= 9);
    const dictionary = new Set(long);
    return long
      .slice(8)
      .map((_, r) =>
        long
          .slice(r, r + 9)
          .map((word, i) => word[i])
          .join('')
      )
      .filter((word) => dictionary.has(word));
  },
  ...indexed(9, {
    javascript: `for (let start = 0; start + 9 <= count; start++) {
  let candidate = "";
  for (let j = 0; j < 9; j++) {
    candidate += ut_scalar_at(words[rows[start + j]], j);
  }
${indent(showWord.javascript, 2)}
}`,
    python: `for end in range(8, length):
    candidate = ""
    for offset in range(9):
        row = indices[end - 8 + offset]
        candidate += ut_scalar_at(words[row], offset)
${indent(showWord.python, 4)}`,
    go: `for r := 0; r < n - 8; r++ {
    candidate := ""
    for pos := r; pos < r + 9; pos++ {
        line := words[selected[pos]]
        candidate += ut_scalar_at(line, pos - r)
    }
${indent(showWord.go, 4)}
}`,
    rust: `for start in 0..(count - 8) {
    let mut candidate = String::new();
    for col in 0..9 {
        let row = rows[(start + col) as usize];
        candidate.push_str(&ut_scalar_at(&words[row as usize], col));
    }
${indent(showWord.rust, 4)}
}`,
  }),
};

const changeable = {
  pageid: 13294,
  revision: 420642,
  count: 26,
  words: [
    'aristotelean',
    'aristotelian',
    'claustrophobia',
    'claustrophobic',
    'committeeman',
    'committeemen',
    'committeewoman',
    'committeewomen',
    'abcdefghijk',
    'abcdefghijl',
  ],
  more: [
    'abcdefghijkl',
    'abcdefghijklmn',
    'abcdefghiikl',
    'abcxefghijkl',
    'xbcdefghijkl',
    'xbxdeyghijkl',
  ],
  matches(entries) {
    const long = entries.filter((word) => word.length > 11);
    return long.flatMap((first, r) =>
      long
        .slice(r + 1)
        .filter(
          (second) =>
            second.length === first.length &&
            [...first].filter((letter, i) => letter !== second[i]).length === 1
        )
        .map((second) => `${first} ${second}`)
    );
  },
  ...indexed(12, {
    javascript: `for (let a = 0; a < count; a++) {
  const first = words[rows[a]];
  const width = ut_scalar_length(first);
  for (let b = a + 1; b < count; b++) {
    const second = words[rows[b]];
    if (ut_scalar_length(second) === width) {
      let differences = 0;
      let j = 0;
      while (j < width && differences < 2) {
        if (ut_scalar_at(first, j) !== ut_scalar_at(second, j)) {
          differences++;
        }
        j++;
      }
      if (differences === 1) {
        console.log(\`\${first} \${second}\`);
      }
    }
  }
}`,
    python: `for i in range(length):
    left = words[indices[i]]
    width = ut_scalar_length(left)
    for j in range(i + 1, length):
        right = words[indices[j]]
        if ut_scalar_length(right) == width:
            changes = 0
            k = width
            while k > 0 and changes <= 1:
                k -= 1
                if ut_scalar_at(left, k) != ut_scalar_at(right, k):
                    changes += 1
            if changes == 1:
                print(f"{left} {right}")`,
    go: `for i := 0; i < n; i++ {
    a := words[selected[i]]
    length := ut_scalar_length(a)
    for j := i + 1; j < n; j++ {
        b := words[selected[j]]
        if ut_scalar_length(b) == length {
            same := 0
            for pos := 0; pos < length; pos++ {
                if ut_scalar_at(a, pos) == ut_scalar_at(b, pos) {
                    same++
                }
            }
            if same == length - 1 {
                fmt.Printf("%s %s\\n", a, b)
            }
        }
    }
}`,
    rust: `for a in 0..count {
    let left = words[rows[a as usize] as usize].clone();
    let n = ut_scalar_length(&left);
    for b in (a + 1)..count {
        let right = words[rows[b as usize] as usize].clone();
        if ut_scalar_length(&right) == n {
            let mut j = 0;
            while j < n && ut_scalar_at(&left, j) == ut_scalar_at(&right, j) {
                j += 1;
            }
            if j < n {
                let mut end = n;
                while end > j + 1 && ut_scalar_at(&left, end - 1) == ut_scalar_at(&right, end - 1) {
                    end -= 1;
                }
                if end == j + 1 {
                    println!("{} {}", left, right);
                }
            }
        }
    }
}`,
  }),
};

export const lookups = [alternades, odd, replaceE, neighbours, changeable];

export function lookupSources(task) {
  const { javascript, python, go, rust } = withText({
    javascript: `const words = readFileLines("unixdict.txt");
const size = words.length;
${task.javascript}`,
    python: `words = read_file_lines("unixdict.txt")
size = len(words)
${task.python}`,
    go: `func main() {
    words := utReadFileLines("unixdict.txt")
    size := len(words)
${indent(task.go, 4)}
}`,
    rust: `fn main() {
    let words = read_file_lines("unixdict.txt");
    let size = words.len() as i64;
${indent(task.rust, 4)}
}`,
  });
  return {
    source: `import { readFileLines } from './common-library.mjs';

${javascript}
`,
    sources: {
      python: `from common_library import read_file_lines

${python}
`,
      go: `package main

import "fmt"

${go}
`,
      rust: `mod common_library;
use common_library::read_file_lines;

${rust}
`,
    },
  };
}
