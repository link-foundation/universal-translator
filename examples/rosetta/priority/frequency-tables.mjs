import { withText } from './strings.mjs';
const texts = [
  '',
  'abc',
  'b!👩a3c',
  'abcAbC',
  'only digits 123',
  'aabaacccbcbb',
  'bbbccaaa',
  'aaaa',
  'aabcbc',
  'ABC',
];
const correlation = withText({
  pageid: 20575,
  revision: 420238,
  name: 'balanced',
  inputs: texts.map((t) => [t]),
  predicates: true,
  expected: texts.map((t) =>
    Number(new Set(['a', 'b', 'c'].map((c) => t.split(c).length)).size === 1)
  ),
  javascript: `function balanced(text) {
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const letter = ut_scalar_at(text, i);
    if (letter === "a") {
      a++;
    } else if (letter === "b") {
      b++;
    } else if (letter === "c") {
      c++;
    }
  }
  return a === b && b === c;
}`,
  python: `def balanced(text):
    a = 0
    b = 0
    c = 0
    for i in range(ut_scalar_length(text)):
        letter = ut_scalar_at(text, i)
        if letter == "a":
            a += 1
        elif letter == "b":
            b += 1
        elif letter == "c":
            c += 1
    return a == b and b == c`,
  go: `func balanced(text string) bool {
  a := 0
  b := 0
  c := 0
  for i := 0; i < ut_scalar_length(text); i++ {
    letter := ut_scalar_at(text, i)
    if letter == "a" {
      a++
    } else if letter == "b" {
      b++
    } else if letter == "c" {
      c++
    }
  }
  return a == b && b == c
}`,
  rust: `fn balanced(text: &str) -> bool {
  let mut a = 0;
  let mut b = 0;
  let mut c = 0;
  for i in 0..ut_scalar_length(text) {
    let letter = ut_scalar_at(text, i);
    if letter == "a" {
      a += 1;
    } else if letter == "b" {
      b += 1;
    } else if letter == "c" {
      c += 1;
    }
  }
  return a == b && b == c;
}`,
});
// Nonnegative values with one- or two-digit stems. Keep empty rows.
const datasets = [
  [
    12, 127, 28, 42, 39, 113, 42, 18, 44, 118, 44, 37, 113, 124, 37, 48, 127,
    36, 29, 31, 125, 139, 131, 115, 105, 132, 104, 123, 35, 113, 122, 42, 117,
    119, 58, 109, 23, 105, 63, 27, 44, 105, 99, 41, 128, 121, 116, 125, 32, 61,
    37, 127, 29, 113, 121, 58, 114, 126, 53, 114, 96, 25, 109, 7, 31, 141, 46,
    13, 27, 43, 117, 116, 27, 7, 68, 40, 31, 115, 124, 42, 128, 52, 71, 118,
    117, 38, 27, 106, 33, 117, 116, 111, 40, 119, 47, 105, 57, 122, 109, 124,
    115, 43, 120, 43, 27, 27, 18, 28, 48, 125, 107, 114, 34, 133, 45, 120, 30,
    127, 31, 116, 146,
  ],
  [5, 0, 29, 25, 5, 21],
  [100, 99, 200, 101, 103],
];
const leaves = {
  pageid: 2998,
  revision: 416580,
  name: 'plot',
  inputs: datasets.map((row) => [row]),
  expected: datasets.map((row) => {
    const lines = Array.from(
      { length: Math.floor(Math.max(...row) / 10) + 1 },
      (_, stem) => `${String(stem).padStart(2)} |`
    );
    for (const n of [...row].sort((a, b) => a - b)) {
      lines[Math.floor(n / 10)] += ` ${n % 10}`;
    }
    return lines.join('\n');
  }),
  javascript: `function plot(values) {
  let high = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[i] > high) {
      high = values[i];
    }
  }
  const freq = new Array(high + 1).fill(0);
  for (let j = 0; j < values.length; j++) {
    freq[values[j]]++;
  }
  let out = "";
  for (let n = 0; n <= high; n++) {
    const leaf = n % 10;
    if (leaf === 0) {
      const stem = Math.floor(n / 10);
      if (stem > 0) {
        out += "\\n";
      }
      if (stem < 10) {
        out += " ";
      }
      out = \`\${out}\${stem} |\`;
    }
    for (let k = 0; k < freq[n]; k++) {
      out = \`\${out} \${leaf}\`;
    }
  }
  return out;
}`,
  python: `def plot(values):
    high = 0
    for i in range(len(values)):
        if values[i] > high:
            high = values[i]
    freq = [0] * (high + 1)
    for j in range(len(values)):
        freq[values[j]] += 1
    out = ""
    for n in range(high + 1):
        leaf = n % 10
        if leaf == 0:
            stem = n // 10
            if stem > 0:
                out += "\\n"
            if stem < 10:
                out += " "
            out = f"{out}{stem} |"
        for k in range(freq[n]):
            out = f"{out} {leaf}"
    return out`,
  go: `func plot(values []int) string {
  high := 0
  for i := 0; i < len(values); i++ {
    if values[i] > high {
      high = values[i]
    }
  }
  freq := make([]int, high + 1)
  for j := 0; j < len(values); j++ {
    freq[values[j]]++
  }
  out := ""
  for n := 0; n <= high; n++ {
    leaf := n % 10
    if leaf == 0 {
      stem := n / 10
      if stem > 0 {
        out += "\\n"
      }
      if stem < 10 {
        out += " "
      }
      out = fmt.Sprintf("%v%v |", out, stem)
    }
    for k := 0; k < freq[n]; k++ {
      out = fmt.Sprintf("%v %v", out, leaf)
    }
  }
  return out
}`,
  rust: `fn plot(values: Vec<i64>) -> String {
  let mut high = 0;
  for i in 0..values.len() as i64 {
    if values[i as usize] > high {
      high = values[i as usize];
    }
  }
  let mut freq = vec![0; (high + 1) as usize];
  for j in 0..values.len() as i64 {
    freq[values[j as usize] as usize] += 1;
  }
  let mut out = String::new();
  for n in 0..high + 1 {
    let leaf = n % 10;
    if leaf == 0 {
      let stem = n / 10;
      if stem > 0 {
        out.push_str("\\n");
      }
      if stem < 10 {
        out.push_str(" ");
      }
      out = format!("{}{} |", out, stem);
    }
    for k in 0..freq[n as usize] {
      out = format!("{} {}", out, leaf);
    }
  }
  return out;
}`,
};
export const frequencyTables = [correlation, leaves];
