import { withText } from './strings.mjs';
// Embed each local word list as a newline-delimited data URL for
// provenance. Match ASCII case-insensitively and reject unmapped
// words. Store the key sequences by position to retain long words.
const lists = [
  [
    'Briticisms',
    'criticisms',
    'home',
    'good',
    'gone',
    'hood',
    'cat',
    'bat',
    'dog',
    '123',
    'well-read',
  ],
  ['tree', 'used', 'rose', 'code', 'abcd'],
  ['one', 'two', 'three'],
  ['--', '1', ''],
];
const groups = ['ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
const inputs = lists.map((words) => [
  words,
  `data:text/plain,${encodeURIComponent(words.join('\n'))}`,
  groups.join('') + groups.join('').toLowerCase(),
]);
function reference([words, source]) {
  const digits = new Map(
    groups.flatMap((s, i) => [...s].map((c) => [c, i + 2]))
  );
  const counts = new Map();
  let accepted = 0;
  for (const word of words) {
    const code = [...word.toUpperCase()].map((c) => digits.get(c));
    if (!code.length || code.includes(undefined)) {
      continue;
    }
    accepted++;
    const signature = code.join('');
    counts.set(signature, (counts.get(signature) || 0) + 1);
  }
  const shared = [...counts.values()].filter((n) => n > 1).length;
  return `There are ${accepted} words in ${
    source
  } which can be represented by the digit key mapping. They require ${
    counts.size
  } digit combinations to represent them. ${
    shared
  } digit combinations represent Textonyms.`;
}
const phone = withText({
  pageid: 10508,
  revision: 419917,
  textLists: true,
  inputs,
  expected: inputs.map(reference),
  name: `phone`,
  javascript: `function phone(words, source, letters) {
  const total = words.length;
  let width = 1;
  for (let i = 0; i < total; i++) {
    const length = ut_scalar_length(words[i]);
    if (length > width) {
      width = length;
    }
  }
  const keys = new Array(width * total).fill(0);
  const amounts = new Array(total).fill(0);
  let accepted = 0;
  let count = 0;
  let shared = 0;
  for (let w = 0; w < total; w++) {
    const n = ut_scalar_length(words[w]);
    let valid = 1;
    for (let j = 0; j < n; j++) {
      const ch = ut_scalar_at(words[w], j);
      let digit = 0;
      for (let k = 0; k < 52; k++) {
        if (ut_scalar_compare(ch, ut_scalar_at(letters, k)) === 0) {
          const index = k % 26;
          if (index < 18) {
            digit = 2 + Math.floor(index / 3);
          } else {
            if (index === 18) {
              digit = 7;
            } else {
              if (index <= 21) {
                digit = 8;
              } else {
                digit = 9;
              }
            }
          }
        }
      }
      if (digit === 0) {
        valid = 0;
      }
      keys[w * width + j] = digit;
    }
    if (n > 0 && valid === 1) {
      accepted += 1;
      let target = w;
      for (let r = 0; r < w; r++) {
        if (amounts[r] > 0) {
          let equal = 1;
          for (let p = 0; p < width; p++) {
            if (keys[w * width + p] !== keys[r * width + p]) {
              equal = 0;
            }
          }
          if (equal === 1) {
            target = r;
          }
        }
      }
      amounts[target] += 1;
      if (amounts[target] === 1) {
        count += 1;
      }
      if (amounts[target] === 2) {
        shared += 1;
      }
    }
  }
  let out = "";
  out += "There are ";
  out = \`\${out}\${accepted}\`;
  out += " words in ";
  out += source;
  out += " which can be represented by the digit key mapping. They require ";
  out = \`\${out}\${count}\`;
  out += " digit combinations to represent them. ";
  out = \`\${out}\${shared}\`;
  out += " digit combinations represent Textonyms.";
  return out;
}`,
  python: `def phone(words, source, letters):
    total = len(words)
    width = 1
    for i in range(0, total):
        length = ut_scalar_length(words[i])
        if length > width:
            width = length
    keys = [0] * (width * total)
    amounts = [0] * (total)
    accepted = 0
    count = 0
    shared = 0
    for w in range(0, total):
        n = ut_scalar_length(words[w])
        valid = 1
        for j in range(0, n):
            ch = ut_scalar_at(words[w], j)
            digit = 0
            for k in range(0, 52):
                if ut_scalar_compare(ch, ut_scalar_at(letters, k)) == 0:
                    index = k % 26
                    if index < 18:
                        digit = 2 + index // 3
                    else:
                        if index == 18:
                            digit = 7
                        else:
                            if index <= 21:
                                digit = 8
                            else:
                                digit = 9
            if digit == 0:
                valid = 0
            keys[w * width + j] = digit
        if n > 0 and valid == 1:
            accepted += 1
            target = w
            for r in range(0, w):
                if amounts[r] > 0:
                    equal = 1
                    for p in range(0, width):
                        if keys[w * width + p] != keys[r * width + p]:
                            equal = 0
                    if equal == 1:
                        target = r
            amounts[target] += 1
            if amounts[target] == 1:
                count += 1
            if amounts[target] == 2:
                shared += 1
    out = ""
    out += "There are "
    out = f"{out}{accepted}"
    out += " words in "
    out += source
    out += " which can be represented by the digit key mapping. They require "
    out = f"{out}{count}"
    out += " digit combinations to represent them. "
    out = f"{out}{shared}"
    out += " digit combinations represent Textonyms."
    return out`,
  go: `func phone(words []string, source string, letters string) string {
  total := len(words)
  width := 1
  for i := 0; i < total; i++ {
    length := ut_scalar_length(words[i])
    if length > width {
      width = length
    }
  }
  keys := make([]int, width * total)
  amounts := make([]int, total)
  accepted := 0
  count := 0
  shared := 0
  for w := 0; w < total; w++ {
    n := ut_scalar_length(words[w])
    valid := 1
    for j := 0; j < n; j++ {
      ch := ut_scalar_at(words[w], j)
      digit := 0
      for k := 0; k < 52; k++ {
        if ut_scalar_compare(ch, ut_scalar_at(letters, k)) == 0 {
          index := k % 26
          if index < 18 {
            digit = 2 + index / 3
          } else {
            if index == 18 {
              digit = 7
            } else {
              if index <= 21 {
                digit = 8
              } else {
                digit = 9
              }
            }
          }
        }
      }
      if digit == 0 {
        valid = 0
      }
      keys[w * width + j] = digit
    }
    if n > 0 && valid == 1 {
      accepted += 1
      target := w
      for r := 0; r < w; r++ {
        if amounts[r] > 0 {
          equal := 1
          for p := 0; p < width; p++ {
            if keys[w * width + p] != keys[r * width + p] {
              equal = 0
            }
          }
          if equal == 1 {
            target = r
          }
        }
      }
      amounts[target] += 1
      if amounts[target] == 1 {
        count += 1
      }
      if amounts[target] == 2 {
        shared += 1
      }
    }
  }
  out := ""
  out += "There are "
  out = fmt.Sprintf("%v%v", out, accepted)
  out += " words in "
  out += source
  out += " which can be represented by the digit key mapping. They require "
  out = fmt.Sprintf("%v%v", out, count)
  out += " digit combinations to represent them. "
  out = fmt.Sprintf("%v%v", out, shared)
  out += " digit combinations represent Textonyms."
  return out
}`,
  rust: `fn phone(words: Vec<String>, source: &str, letters: &str) -> String {
  let total = words.len() as i64;
  let mut width = 1;
  for i in 0..total {
    let length = ut_scalar_length(&words[(i) as usize]);
    if length > width {
      width = length;
    }
  }
  let mut keys = vec![0; (width * total) as usize];
  let mut amounts = vec![0; (total) as usize];
  let mut accepted = 0;
  let mut count = 0;
  let mut shared = 0;
  for w in 0..total {
    let n = ut_scalar_length(&words[(w) as usize]);
    let mut valid = 1;
    for j in 0..n {
      let ch = ut_scalar_at(&words[(w) as usize], j);
      let mut digit = 0;
      for k in 0..52 {
        if ut_scalar_compare(&ch, &ut_scalar_at(letters, k)) == 0 {
          let index = k % 26;
          if index < 18 {
            digit = 2 + index / 3;
          } else {
            if index == 18 {
              digit = 7;
            } else {
              if index <= 21 {
                digit = 8;
              } else {
                digit = 9;
              }
            }
          }
        }
      }
      if digit == 0 {
        valid = 0;
      }
      keys[(w * width + j) as usize] = digit;
    }
    if n > 0 && valid == 1 {
      accepted += 1;
      let mut target = w;
      for r in 0..w {
        if amounts[(r) as usize] > 0 {
          let mut equal = 1;
          for p in 0..width {
            if keys[(w * width + p) as usize] != keys[(r * width + p) as usize] {
              equal = 0;
            }
          }
          if equal == 1 {
            target = r;
          }
        }
      }
      amounts[(target) as usize] += 1;
      if amounts[(target) as usize] == 1 {
        count += 1;
      }
      if amounts[(target) as usize] == 2 {
        shared += 1;
      }
    }
  }
  let mut out = String::new();
  out.push_str("There are ");
  out = format!("{}{}", out, accepted);
  out.push_str(" words in ");
  out.push_str(source);
  out.push_str(" which can be represented by the digit key mapping. They require ");
  out = format!("{}{}", out, count);
  out.push_str(" digit combinations to represent them. ");
  out = format!("{}{}", out, shared);
  out.push_str(" digit combinations represent Textonyms.");
  return out;
}`,
});
export const phoneWords = [phone];
