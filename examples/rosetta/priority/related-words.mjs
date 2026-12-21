import { indent, lookup } from './dictionary-search.mjs';

// The reference tests ASCII codes directly. The programs use the twelve
// prime positions in the two ASCII letter ranges, or derive them by division.
const primeWords = {
  pageid: 13289,
  revision: 420749,
  count: 36,
  words: [
    'a',
    'age',
    'agee',
    'a1',
    'bad',
    'CGIOSY',
    'CGIOSYZ',
    'egg',
    'game',
    'magma',
    'make',
    'queen',
    'q',
    'z',
  ],
  select(word) {
    return (
      /^[A-Za-z]+$/u.test(word) &&
      [...word].every((letter) => {
        const n = letter.codePointAt(0);
        for (let d = 2; d * d <= n; d++) {
          if (n % d === 0) {
            return false;
          }
        }
        return true;
      })
    );
  },
  javascript: `function accepts(word) {
  const valid = "CGIOSYaegkmq";
  for (let i = 0; i < ut_scalar_length(word); i++) {
    const letter = ut_scalar_at(word, i);
    let at = 0;
    while (at < 12 && ut_scalar_at(valid, at) !== letter) {
      at++;
    }
    if (at === 12) return 0;
  }
  return 1;
}`,
  python: `def accepts(word):
    letters = "abcdefghijklmnopqrstuvwxyz"
    capitals = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for i in range(ut_scalar_length(word)):
        letter = ut_scalar_at(word, i)
        code = 0
        for k in range(26):
            if ut_scalar_at(letters, k) == letter:
                code = k + 97
            elif ut_scalar_at(capitals, k) == letter:
                code = k + 65
        if code == 0:
            return 0
        for divisor in range(2, 12):
            if code % divisor == 0:
                return 0
    return 1`,
  go: `func accepts(word string) int {
    n := ut_scalar_length(word)
    for i := n - 1; i >= 0; i-- {
        ch := ut_scalar_at(word, i)
        found := 0
        for j := 0; j < 6; j++ {
            if ch == ut_scalar_at("aegkmq", j) || ch == ut_scalar_at("CGIOSY", j) {
                found = 1
            }
        }
        if found == 0 {
            return 0
        }
    }
    return 1
}`,
  rust: `fn accepts(word: &str) -> i64 {
    let mut i = 0;
    while i < ut_scalar_length(word) {
        let c = ut_scalar_at(word, i);
        let mut code = 0;
        for offset in 0..26 {
            if c == ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", offset) {
                code = offset + 65;
            }
            if c == ut_scalar_at("abcdefghijklmnopqrstuvwxyz", offset) {
                code = offset + 97;
            }
        }
        if code % 2 == 0 {
            return 0;
        }
        let mut divisor = 3;
        while divisor * divisor <= code {
            if code % divisor == 0 {
                return 0;
            }
            divisor += 2;
        }
        i += 1;
    }
    1
}`,
};

const foundPair = lookup('candidate', {
  javascript: `total++;
if (total <= 5) console.log(\`\${word} \${candidate}\`);`,
  python: `if total < 5:
    print(f"{word} {candidate}")
total += 1`,
  go: `total++
if total <= 5 {
    fmt.Printf("%s %s\\n", word, candidate)
}`,
  rust: `if total < 5 {
    println!("{} {}", word, candidate);
}
total += 1;`,
});

const backwards = {
  pageid: 8931,
  revision: 417610,
  count: 6,
  words: [
    'a',
    'able',
    'abut',
    'ac',
    'ah',
    'al',
    'am',
    'ca',
    'elba',
    'ha',
    'la',
    'level',
    'ma',
    'tuba',
  ],
  more: ['ab', 'ba', 'evil', 'lager', 'live', 'madam', 'regal', 'rotor', 'xyz'],
  matches(entries) {
    const seen = new Set(entries);
    const pairs = [];
    for (const word of entries) {
      const other = [...word].reverse().join('');
      seen.delete(word);
      if (seen.has(other)) {
        pairs.push(`${word} ${other}`);
      }
    }
    return [...pairs.slice(0, 5), String(pairs.length)];
  },
  javascript: `let total = 0;
for (let r = 0; r < size; r++) {
  const word = words[r];
  let candidate = "";
  for (let i = ut_scalar_length(word) - 1; i >= 0; i--) {
    candidate += ut_scalar_at(word, i);
  }
  if (ut_scalar_compare(word, candidate) < 0) {
${indent(foundPair.javascript, 4)}
  }
}
console.log(total);`,
  python: `total = 0
for row in range(size):
    word = words[row]
    candidate = ""
    for i in range(ut_scalar_length(word)):
        candidate = ut_scalar_at(word, i) + candidate
    if ut_scalar_compare(candidate, word) > 0:
${indent(foundPair.python, 8)}
print(total)`,
  go: `total := 0
for row := 0; row < size; row++ {
    word := words[row]
    n := ut_scalar_length(word)
    candidate := ""
    for offset := 1; offset <= n; offset++ {
        candidate += ut_scalar_at(word, n - offset)
    }
    if ut_scalar_compare(word, candidate) < 0 {
${indent(foundPair.go, 8)}
    }
}
fmt.Println(total)`,
  rust: `let mut total = 0;
for row in 0..size {
    let word = words[row as usize].clone();
    let mut candidate = String::new();
    let mut remaining = ut_scalar_length(&word);
    while remaining > 0 {
        remaining -= 1;
        candidate.push_str(&ut_scalar_at(&word, remaining));
    }
    if ut_scalar_compare(&candidate, &word) > 0 {
${indent(foundPair.rust, 8)}
    }
}
println!("{}", total);`,
};

const includeRotation = lookup('candidate', {
  javascript: 'present = 1;',
  python: 'found = 1',
  go: 'exists = 1',
  rust: 'seen = 1;',
});

const rim = {
  pageid: 12469,
  revision: 417675,
  count: 3,
  words: [
    'ah',
    'ate',
    'eat',
    'eta',
    'ha',
    'iii',
    'ooo',
    'tea',
    'tap',
    'pta',
    'apt',
  ],
  more: [
    'abc',
    'bca',
    'abcde',
    'bcdea',
    'cdeab',
    'deabc',
    'eabcd',
    'abab',
    'baba',
    'aaa',
    'zoo',
  ],
  matches(entries) {
    const dictionary = new Set(entries);
    return entries.flatMap((word) => {
      if (word.length <= 2) {
        return [];
      }
      const rotations = [
        ...new Set(
          Array.from(word, (_, i) => word.slice(i) + word.slice(0, i))
        ),
      ];
      return rotations.length > 1 &&
        rotations.every((s) => s >= word && dictionary.has(s))
        ? [rotations.join(' ')]
        : [];
    });
  },
  javascript: `for (let r = 0; r < size; r++) {
  const word = words[r];
  const n = ut_scalar_length(word);
  if (n > 2) {
    let row = word;
    let valid = 1;
    let offset = 1;
    while (offset < n && valid === 1) {
      let candidate = ut_scalar_slice(word, offset, n);
      candidate += ut_scalar_slice(word, 0, offset);
      if (candidate === word) {
        offset = n;
      } else {
        let present = 0;
        if (ut_scalar_compare(candidate, word) > 0) {
${indent(includeRotation.javascript, 10)}
        }
        valid = present;
        row += " ";
        row += candidate;
        offset++;
      }
    }
    if (valid === 1 && row !== word) console.log(row);
  }
}`,
  python: `for r in range(size):
    word = words[r]
    n = ut_scalar_length(word)
    if n > 2:
        output = word
        candidate = word
        valid = 1
        for i in range(1, n):
            if valid == 1:
                candidate = ut_scalar_slice(candidate, 1, n) + ut_scalar_at(candidate, 0)
                if candidate == word:
                    valid = 2
                else:
                    found = 0
                    if ut_scalar_compare(word, candidate) < 0:
${indent(includeRotation.python, 24)}
                    valid = found
                    output += " "
                    output += candidate
        if valid > 0 and output != word:
            print(output)`,
  go: `for r := 0; r < size; r++ {
    word := words[r]
    n := ut_scalar_length(word)
    if n > 2 {
        twice := word + word
        result := word
        valid := 1
        for i := 1; i < n; i++ {
            if valid == 1 {
                candidate := ut_scalar_slice(twice, i, i + n)
                if candidate == word {
                    valid = 2
                } else {
                    exists := 0
                    if ut_scalar_compare(candidate, word) > 0 {
${indent(includeRotation.go, 24)}
                    }
                    valid = exists
                    result += " "
                    result += candidate
                }
            }
        }
        if valid > 0 && result != word {
            fmt.Println(result)
        }
    }
}`,
  rust: `for r in 0..size {
    let word = words[r as usize].clone();
    let n = ut_scalar_length(&word);
    if n > 2 {
        let mut row = word.clone();
        let mut valid = 1;
        let mut i = 1;
        while i < n && valid == 1 {
            let mut candidate = ut_scalar_slice(&word, i, n);
            candidate.push_str(&ut_scalar_slice(&word, 0, i));
            if candidate == word {
                i = n;
            } else {
                let mut seen = 0;
                if ut_scalar_compare(&word, &candidate) < 0 {
${indent(includeRotation.rust, 20)}
                }
                valid = seen;
                row.push_str(" ");
                row.push_str(&candidate);
                i += 1;
            }
        }
        if valid == 1 && row != word {
            println!("{}", row);
        }
    }
}`,
};

export const relatedWords = [primeWords, backwards, rim];
