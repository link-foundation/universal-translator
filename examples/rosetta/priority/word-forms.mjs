import { withText } from './strings.mjs';

// Preserve spaces between English words. A word with no vowel makes
// one complete rotation before receiving its suffix.
const sentences = [
  'pig',
  'hello',
  'pig hello apple',
  'the quick brown fox',
  '  apple   rhythms ',
  'APPLE',
  'A B C',
  '',
];
const pig = withText({
  pageid: 21712,
  revision: 420745,
  name: 'pig_latin',
  inputs: sentences.map((s) => [s]),
  expected: sentences.map((s) =>
    s.replace(/[a-z]+/gi, (word) =>
      word.replace(/^([^aeiou]*)(.*)$/i, '$2$1ay')
    )
  ),
  javascript: `function pig_latin(text) {
  const size = ut_scalar_length(text);
  let result = "";
  let start = 0;
  let vowel = -1;
  for (let i = 0; i <= size; i++) {
    if (i === size || ut_scalar_compare(ut_scalar_at(text, i), " ") === 0) {
      if (start < i) {
        if (vowel < 0) {
          vowel = i;
        }
        result += ut_scalar_slice(text, vowel, i);
        result += ut_scalar_slice(text, start, vowel);
        result += "ay";
      }
      if (i < size) {
        result += " ";
      }
      start = i + 1;
      vowel = -1;
    } else if (vowel < 0) {
      for (let j = 0; j < 10; j++) {
        if (ut_scalar_compare(ut_scalar_at(text, i), ut_scalar_at("aeiouAEIOU", j)) === 0) {
          vowel = i;
        }
      }
    }
  }
  return result;
}`,
  python: `def pig_latin(sentence):
    result = ""
    pos = 0
    size = ut_scalar_length(sentence)
    while pos < size:
        if ut_scalar_compare(ut_scalar_at(sentence, pos), " ") == 0:
            result += " "
            pos += 1
        else:
            start = pos
            split = -1
            while pos < size and ut_scalar_compare(ut_scalar_at(sentence, pos), " ") != 0:
                if split == -1:
                    for k in range(10):
                        if ut_scalar_compare(ut_scalar_at("AEIOUaeiou", k), ut_scalar_at(sentence, pos)) == 0:
                            split = pos
                pos += 1
            if split == -1:
                split = start
            result += ut_scalar_slice(sentence, split, pos)
            result += ut_scalar_slice(sentence, start, split)
            result += "ay"
    return result`,
  go: `func pig_latin(words string) string {
    n := ut_scalar_length(words)
    answer := ""
    start := 0
    for start < n {
        end := start
        for end < n && ut_scalar_compare(ut_scalar_at(words, end), " ") != 0 {
            end++
        }
        if end > start {
            pivot := end
            for i := end - 1; i >= start; i-- {
                for v := 0; v < 10; v++ {
                    if ut_scalar_compare(ut_scalar_at(words, i), ut_scalar_at("aeiouAEIOU", v)) == 0 {
                        pivot = i
                    }
                }
            }
            answer += ut_scalar_slice(words, pivot, end)
            answer += ut_scalar_slice(words, start, pivot)
            answer += "ay"
        }
        if end < n {
            answer += " "
        }
        start = end + 1
    }
    return answer
}`,
  rust: `fn pig_latin(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    let mut begin = 0;
    for end in 0..n + 1 {
        if end == n || ut_scalar_compare(&ut_scalar_at(text, end), " ") == 0 {
            if end > begin {
                let mut cut = begin;
                let mut found = false;
                while cut < end && !found {
                    for k in 0..10 {
                        if ut_scalar_compare(&ut_scalar_at(text, cut), &ut_scalar_at("aeiouAEIOU", k)) == 0 {
                            found = true;
                        }
                    }
                    if !found {
                        cut += 1;
                    }
                }
                result.push_str(&ut_scalar_slice(text, cut, end));
                result.push_str(&ut_scalar_slice(text, begin, cut));
                result.push_str("ay");
            }
            if end < n {
                result.push_str(" ");
            }
            begin = end + 1;
        }
    }
    return result;
}`,
});

const comparisons = [
  ['ALLOW', 'LOLLY'],
  ['APPLE', 'PUPPY'],
  ['robot', 'ooooo'],
  ['aaab', 'baaa'],
  ['aA!', 'Aa!'],
  ['BELL', 'BELL'],
  ['ABC', 'XYZ'],
  ['', ''],
];
const marks = withText({
  pageid: 14162,
  revision: 418298,
  name: 'letter_marks',
  inputs: comparisons,
  expected: comparisons.map(([answer, guess]) => {
    const remaining = new Map();
    for (const [i, letter] of [...answer].entries()) {
      if (letter !== guess[i]) {
        remaining.set(letter, (remaining.get(letter) ?? 0) + 1);
      }
    }
    return [...guess]
      .map((letter, i) => {
        if (letter === answer[i]) {
          return 2;
        }
        if (!remaining.get(letter)) {
          return 0;
        }
        remaining.set(letter, remaining.get(letter) - 1);
        return 1;
      })
      .join('');
  }),
  javascript: `function letter_marks(answer, guess) {
  const size = ut_scalar_length(guess);
  const used = new Array(size).fill(0);
  for (let k = 0; k < size; k++) {
    if (ut_scalar_compare(ut_scalar_at(answer, k), ut_scalar_at(guess, k)) === 0) {
      used[k] = 1;
    }
  }
  let output = "";
  for (let i = 0; i < size; i++) {
    const letter = ut_scalar_at(guess, i);
    if (ut_scalar_compare(letter, ut_scalar_at(answer, i)) === 0) {
      output += "2";
    } else {
      let j = 0;
      while (j < size && (used[j] === 1 || ut_scalar_compare(letter, ut_scalar_at(answer, j)) !== 0)) {
        j++;
      }
      if (j === size) {
        output += "0";
      } else {
        used[j] = 1;
        output += "1";
      }
    }
  }
  return output;
}`,
  python: `def letter_marks(answer, guess):
    n = ut_scalar_length(answer)
    marks = [0] * n
    for i in range(n):
        if ut_scalar_compare(ut_scalar_at(answer, i), ut_scalar_at(guess, i)) == 0:
            marks[i] = 2
    for j in range(n):
        if marks[j] != 2:
            k = 0
            while k < n and (marks[k] != 0 or ut_scalar_compare(ut_scalar_at(answer, j), ut_scalar_at(guess, k)) != 0):
                k += 1
            if k < n:
                marks[k] = 1
    result = ""
    for p in range(n):
        result += ut_scalar_at("012", marks[p])
    return result`,
  go: `func letter_marks(answer string, guess string) string {
    n := ut_scalar_length(answer)
    available := make([]int, n)
    for k := 0; k < n; k++ {
        if ut_scalar_compare(ut_scalar_at(answer, k), ut_scalar_at(guess, k)) != 0 {
            available[k] = 1
        }
    }
    result := ""
    for i := 0; i < n; i++ {
        letter := ut_scalar_at(guess, i)
        if ut_scalar_compare(letter, ut_scalar_at(answer, i)) == 0 {
            result += "2"
        } else {
            mark := "0"
            for j := n - 1; j >= 0; j-- {
                if available[j] == 1 && ut_scalar_compare(mark, "0") == 0 && ut_scalar_compare(letter, ut_scalar_at(answer, j)) == 0 {
                    mark = "1"
                    available[j] = 0
                }
            }
            result += mark
        }
    }
    return result
}`,
  rust: `fn letter_marks(answer: &str, guess: &str) -> String {
    let n = ut_scalar_length(answer);
    let mut used = vec![0; n as usize];
    let mut result = String::new();
    for i in 0..n {
        let c = ut_scalar_at(guess, i);
        if ut_scalar_compare(&c, &ut_scalar_at(answer, i)) == 0 {
            result.push_str("2");
        } else {
            let mut found = false;
            for j in 0..n {
                if !found && used[j as usize] == 0 && ut_scalar_compare(&c, &ut_scalar_at(answer, j)) == 0 && ut_scalar_compare(&c, &ut_scalar_at(guess, j)) != 0 {
                    used[j as usize] = 1;
                    found = true;
                }
            }
            if found {
                result.push_str("1");
            } else {
                result.push_str("0");
            }
        }
    }
    return result;
}`,
});
export const wordForms = [pig, marks];
