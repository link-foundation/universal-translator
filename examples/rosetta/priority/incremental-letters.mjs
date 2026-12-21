import { withText } from './strings.mjs';

const queries = [
  ['abc', 1],
  ['the', 1],
  ['cio', 2],
];

function results(contents, increment) {
  const words = contents.split(/\r?\n/u).filter(Boolean);
  return queries
    .map(([letters, limit]) => {
      const found = words.filter((word) => {
        const [a, b, c] = [...letters]
          .map((letter) => word.split(letter).length - 1)
          .sort((x, y) => x - y);
        return a >= limit + increment && a + 1 === b && b + 1 === c;
      });
      return `${found.join(' ') || '<none>'}\n`;
    })
    .join('');
}

function run(unix, alpha) {
  return {
    files: { 'unixdict.txt': unix, 'words_alpha.txt': alpha },
    stdout: results(unix, 0) + results(alpha, 1),
  };
}

export const incremental = {
  pageid: 20589,
  supplement: 'words_alpha.txt',
  revision: 420785,
  count: 6,
  run,
};

const programs = withText({
  javascript: `function search(path, letters, minimum) {
  const words = readFileLines(path);
  const a = ut_scalar_at(letters, 0);
  const b = ut_scalar_at(letters, 1);
  const c = ut_scalar_at(letters, 2);
  let result = "";
  for (let r = 0; r < words.length; r++) {
    const word = words[r];
    if (ut_scalar_length(word) >= 3 * minimum + 3) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (let i = 0; i < ut_scalar_length(word); i++) {
        const letter = ut_scalar_at(word, i);
        if (letter === a) {
          x++;
        } else if (letter === b) {
          y++;
        } else if (letter === c) {
          z++;
        }
      }
      let low = x;
      let high = x;
      if (y < low) low = y;
      if (z < low) low = z;
      if (y > high) high = y;
      if (z > high) high = z;
      if (low >= minimum && high === low + 2 && x + y + z === 3 * (low + 1)) {
        if (result !== "") result += " ";
        result += word;
      }
    }
  }
  if (result === "") return "<none>";
  return result;
}`,
  python: `def search(path, letters, minimum):
    words = read_file_lines(path)
    first = ut_scalar_at(letters, 0)
    second = ut_scalar_at(letters, 1)
    third = ut_scalar_at(letters, 2)
    result = ""
    for r in range(len(words)):
        word = words[r]
        width = ut_scalar_length(word)
        if width >= 3 * (minimum + 1):
            a = 0
            b = 0
            c = 0
            for i in range(width):
                letter = ut_scalar_at(word, i)
                if letter == first:
                    a += 1
                elif letter == second:
                    b += 1
                elif letter == third:
                    c += 1
            if a > b:
                swap = a
                a = b
                b = swap
            if b > c:
                temp = b
                b = c
                c = temp
            if a > b:
                saved = a
                a = b
                b = saved
            if a >= minimum and b == a + 1 and c == b + 1:
                if result != "":
                    result += " "
                result += word
    if result == "":
        return "<none>"
    return result`,
  go: `func search(path string, letters string, minimum int) string {
    words := utReadFileLines(path)
    out := ""
    for r := 0; r < len(words); r++ {
        word := words[r]
        n := ut_scalar_length(word)
        if n >= minimum * 3 + 3 {
            counts := make([]int, 3)
            for i := 0; i < n; i++ {
                letter := ut_scalar_at(word, i)
                for j := 0; j < 3; j++ {
                    if letter == ut_scalar_at(letters, j) {
                        counts[j]++
                    }
                }
            }
            least := counts[0]
            for k := 1; k < 3; k++ {
                if counts[k] < least {
                    least = counts[k]
                }
            }
            middle := 0
            most := 0
            for p := 0; p < 3; p++ {
                if counts[p] == least + 1 {
                    middle++
                }
                if counts[p] == least + 2 {
                    most++
                }
            }
            if least >= minimum && middle == 1 && most == 1 {
                if out != "" {
                    out += " "
                }
                out += word
            }
        }
    }
    if out == "" {
        return "<none>"
    }
    return out
}`,
  rust: `fn search(path: &str, letters: &str, minimum: i64) -> String {
    let words = read_file_lines(path);
    let mut out = String::new();
    for r in 0..(words.len() as i64) {
        let word = words[r as usize].clone();
        let size = ut_scalar_length(&word);
        if size >= 3 * minimum + 3 {
            let mut low = size;
            let mut high = 0;
            let mut sum = 0;
            for k in 0..3 {
                let key = ut_scalar_at(letters, k);
                let mut hits = 0;
                for i in 0..size {
                    if ut_scalar_at(&word, i) == key {
                        hits += 1;
                    }
                }
                if hits < low {
                    low = hits;
                }
                if hits > high {
                    high = hits;
                }
                sum += hits;
            }
            if low >= minimum && high - low == 2 && sum == 3 * (high - 1) {
                if out != "" {
                    out.push_str(" ");
                }
                out.push_str(&word);
            }
        }
    }
    if out == "" {
        return String::from("<none>");
    }
    out
}`,
});

function calls(format) {
  return ['unixdict.txt', 'words_alpha.txt']
    .flatMap((file, index) =>
      queries.map(([letters, n]) =>
        format(`search("${file}", "${letters}", ${n + index})`)
      )
    )
    .join('\n');
}

export function incrementalFixture() {
  const small =
    'abbccc\nacodablaccab\nabbcc\nbaccarat\naesthete\nsocioeconomic\nabbxyyccc\nciiooo';
  const larger =
    'aabbbcccc\r\nbacccbbac\r\ntthhheeee\r\nscleroticochorioiditis\r\nccciiiiooooo\r\n';
  return {
    revision: incremental.revision,
    scope: 'priority',
    source: `import { readFileLines } from './common-library.mjs';

${programs.javascript}

${calls((call) => `console.log(${call});`)}
`,
    sources: {
      python: `from common_library import read_file_lines

${programs.python}

${calls((call) => `print(${call})`)}
`,
      go: `package main

import "fmt"

${programs.go}

func main() {
${calls((call) => `    fmt.Println(${call})`)}
}
`,
      rust: `mod common_library;
use common_library::read_file_lines;

${programs.rust}

fn main() {
${calls((call) => `    println!("{}", ${call});`)}
}
`,
    },
    runs: [run('', ''), run(small, larger), run(larger, small)],
  };
}
