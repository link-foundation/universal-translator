import { withText } from './strings.mjs';
// Count ASCII word tokens, including keywords, in the sample programs.
// No comments or literals containing words are used. Break ties in
// order of first appearance. Compare scalar scanning and repeated
// selection with regex tokenization and a stable frequency sort.
const inputs = [
  [
    `def squares(n):
    total = 0
    for i in range(n):
        total += i * i
    return total

def cubes(n):
    total = 0
    for i in range(n):
        total += i * i * i
    return total

print(squares(10), cubes(10))`,
  ],
  [
    `function sum2(a, b) {
  return a + b;
}
function sum4(a, b, c, d) {
  const part_1 = sum2(a, b);
  const part_2 = sum2(c, d);
  return sum2(part_1, part_2);
}
console.log(sum4(1, 2, 3, 4));`,
  ],
  ['print(123)'],
  ['x = X + x'],
];
function expected([source]) {
  const freq = new Map();
  for (const [word] of source.matchAll(/[A-Za-z_][A-Za-z_0-9]*/g)) {
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  return [...freq]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => `${word} ${count}`)
    .join('\n');
}
const task = withText({
  pageid: 8009,
  revision: 419959,
  inputs,
  expected: inputs.map(expected),
  name: `frequencies`,
  javascript: `function frequencies(source) {
  let out = "";
  const size = ut_scalar_length(source);
  const starts = new Array(size).fill(0);
  const stops = new Array(size).fill(0);
  const counts = new Array(size).fill(0);
  let length = 0;
  let pos = 0;
  let left = 0;
  while (pos <= size) {
    let allowed = 0;
    if (pos < size) {
      const ch = ut_scalar_at(source, pos);
      if (ut_scalar_compare(ch, "A") >= 0 && ut_scalar_compare(ch, "Z") <= 0) {
        allowed = 1;
      }
      if (ut_scalar_compare(ch, "a") >= 0 && ut_scalar_compare(ch, "z") <= 0) {
        allowed = 1;
      }
      if (ut_scalar_compare(ch, "_") === 0) {
        allowed = 1;
      }
      if (pos > left && ut_scalar_compare(ch, "0") >= 0 && ut_scalar_compare(ch, "9") <= 0) {
        allowed = 1;
      }
    }
    if (allowed === 0) {
      if (pos > left) {
        const word = ut_scalar_slice(source, left, pos);
        let index = 0;
        while (index < length && ut_scalar_compare(word, ut_scalar_slice(source, starts[index], stops[index])) !== 0) {
          index += 1;
        }
        if (index === length) {
          starts[index] = left;
          stops[index] = pos;
          length += 1;
        }
        counts[index] += 1;
      }
      left = pos + 1;
    }
    pos += 1;
  }
  let shown = 0;
  while (shown < 10 && shown < length) {
    let best = 0;
    for (let j = 1; j < length; j++) {
      if (counts[j] > counts[best]) {
        best = j;
      }
    }
    if (shown > 0) {
      out += "\\n";
    }
    const token = ut_scalar_slice(source, starts[best], stops[best]);
    out += token;
    out += " ";
    const amount = counts[best];
    out = \`\${out}\${amount}\`;
    counts[best] = 0;
    shown += 1;
  }
  return out;
}`,
  python: `def frequencies(source):
    out = ""
    size = ut_scalar_length(source)
    starts = [0] * (size)
    stops = [0] * (size)
    counts = [0] * (size)
    length = 0
    pos = 0
    left = 0
    while pos <= size:
        allowed = 0
        if pos < size:
            ch = ut_scalar_at(source, pos)
            if ut_scalar_compare(ch, "A") >= 0 and ut_scalar_compare(ch, "Z") <= 0:
                allowed = 1
            if ut_scalar_compare(ch, "a") >= 0 and ut_scalar_compare(ch, "z") <= 0:
                allowed = 1
            if ut_scalar_compare(ch, "_") == 0:
                allowed = 1
            if pos > left and ut_scalar_compare(ch, "0") >= 0 and ut_scalar_compare(ch, "9") <= 0:
                allowed = 1
        if allowed == 0:
            if pos > left:
                word = ut_scalar_slice(source, left, pos)
                index = 0
                while index < length and ut_scalar_compare(word, ut_scalar_slice(source, starts[index], stops[index])) != 0:
                    index += 1
                if index == length:
                    starts[index] = left
                    stops[index] = pos
                    length += 1
                counts[index] += 1
            left = pos + 1
        pos += 1
    shown = 0
    while shown < 10 and shown < length:
        best = 0
        for j in range(1, length):
            if counts[j] > counts[best]:
                best = j
        if shown > 0:
            out += "\\n"
        token = ut_scalar_slice(source, starts[best], stops[best])
        out += token
        out += " "
        amount = counts[best]
        out = f"{out}{amount}"
        counts[best] = 0
        shown += 1
    return out`,
  go: `func frequencies(source string) string {
  out := ""
  size := ut_scalar_length(source)
  starts := make([]int, size)
  stops := make([]int, size)
  counts := make([]int, size)
  length := 0
  pos := 0
  left := 0
  for pos <= size {
    allowed := 0
    if pos < size {
      ch := ut_scalar_at(source, pos)
      if ut_scalar_compare(ch, "A") >= 0 && ut_scalar_compare(ch, "Z") <= 0 {
        allowed = 1
      }
      if ut_scalar_compare(ch, "a") >= 0 && ut_scalar_compare(ch, "z") <= 0 {
        allowed = 1
      }
      if ut_scalar_compare(ch, "_") == 0 {
        allowed = 1
      }
      if pos > left && ut_scalar_compare(ch, "0") >= 0 && ut_scalar_compare(ch, "9") <= 0 {
        allowed = 1
      }
    }
    if allowed == 0 {
      if pos > left {
        word := ut_scalar_slice(source, left, pos)
        index := 0
        for index < length && ut_scalar_compare(word, ut_scalar_slice(source, starts[index], stops[index])) != 0 {
          index += 1
        }
        if index == length {
          starts[index] = left
          stops[index] = pos
          length += 1
        }
        counts[index] += 1
      }
      left = pos + 1
    }
    pos += 1
  }
  shown := 0
  for shown < 10 && shown < length {
    best := 0
    for j := 1; j < length; j++ {
      if counts[j] > counts[best] {
        best = j
      }
    }
    if shown > 0 {
      out += "\\n"
    }
    token := ut_scalar_slice(source, starts[best], stops[best])
    out += token
    out += " "
    amount := counts[best]
    out = fmt.Sprintf("%v%v", out, amount)
    counts[best] = 0
    shown += 1
  }
  return out
}`,
  rust: `fn frequencies(source: &str) -> String {
  let mut out = String::new();
  let size = ut_scalar_length(source);
  let mut starts = vec![0; (size) as usize];
  let mut stops = vec![0; (size) as usize];
  let mut counts = vec![0; (size) as usize];
  let mut length = 0;
  let mut pos = 0;
  let mut left = 0;
  while pos <= size {
    let mut allowed = 0;
    if pos < size {
      let ch = ut_scalar_at(source, pos);
      if ut_scalar_compare(&ch, "A") >= 0 && ut_scalar_compare(&ch, "Z") <= 0 {
        allowed = 1;
      }
      if ut_scalar_compare(&ch, "a") >= 0 && ut_scalar_compare(&ch, "z") <= 0 {
        allowed = 1;
      }
      if ut_scalar_compare(&ch, "_") == 0 {
        allowed = 1;
      }
      if pos > left && ut_scalar_compare(&ch, "0") >= 0 && ut_scalar_compare(&ch, "9") <= 0 {
        allowed = 1;
      }
    }
    if allowed == 0 {
      if pos > left {
        let word = ut_scalar_slice(source, left, pos);
        let mut index = 0;
        while index < length && ut_scalar_compare(&word, &ut_scalar_slice(source, starts[(index) as usize], stops[(index) as usize])) != 0 {
          index += 1;
        }
        if index == length {
          starts[(index) as usize] = left;
          stops[(index) as usize] = pos;
          length += 1;
        }
        counts[(index) as usize] += 1;
      }
      left = pos + 1;
    }
    pos += 1;
  }
  let mut shown = 0;
  while shown < 10 && shown < length {
    let mut best = 0;
    for j in 1..length {
      if counts[(j) as usize] > counts[(best) as usize] {
        best = j;
      }
    }
    if shown > 0 {
      out.push_str("\\n");
    }
    let token = ut_scalar_slice(source, starts[(best) as usize], stops[(best) as usize]);
    out.push_str(&token);
    out.push_str(" ");
    let amount = counts[(best) as usize];
    out = format!("{}{}", out, amount);
    counts[(best) as usize] = 0;
    shown += 1;
  }
  return out;
}`,
});
export const tokenFrequency = [task];
