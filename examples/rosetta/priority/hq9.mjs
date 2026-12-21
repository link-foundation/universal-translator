import { withText } from './strings.mjs';
import { verseLines } from './verse-lines.mjs';

// Keep the interpreter's output separate from the final accumulator,
// which has no print instruction in the language itself.
const bottles = verseLines.find((task) => task.pageid === 1018);
const song = bottles.expected[0];
const programs = withText({
  javascript: `${bottles.javascript}

const program = readFile("source.hq");
let count = 0;
let output = "";
const size = ut_scalar_length(program);
for (let i = 0; i < size; i++) {
  const op = ut_scalar_at(program, i);
  if (op === "H" || op === "h") output += "Hello, world!\\n";
  if (op === "Q" || op === "q") output += program;
  if (op === "9") {
    output += bottles(99);
    output += "\\n";
  }
  if (op === "+") count++;
}
writeFile("output.txt", output);
console.log(count);`,
  python: `${bottles.python}

source = read_file("source.hq")
accumulator = 0
text = ""
for index in range(ut_scalar_length(source)):
    ch = ut_scalar_at(source, index)
    if ch == "+":
        accumulator += 1
    elif ch == "Q" or ch == "q":
        text += source
    elif ch == "H" or ch == "h":
        text += "Hello, world!\\n"
    elif ch == "9":
        text += bottles(99)
        text += "\\n"
write_file("output.txt", text)
print(accumulator)`,
  go: `${bottles.go}

func main() {
    code := utReadFile("source.hq")
    ops := ut_scalar_characters(code)
    accumulator := 0
    out := ""
    for i := 0; i < len(ops); i++ {
        command := ops[i]
        if command == "q" || command == "Q" {
            out += code
        } else if command == "h" || command == "H" {
            out += "Hello, world!\\n"
        } else if command == "9" {
            out += bottles(99)
            out += "\\n"
        } else if command == "+" {
            accumulator++
        }
    }
    utWriteFile("output.txt", out)
    fmt.Println(accumulator)
}`,
  rust: `${bottles.rust}

fn main() {
    let source = read_file("source.hq");
    let mut total: i64 = 0;
    let mut result = String::new();
    for letter in ut_scalar_characters(&source) {
        if letter == "+" {
            total += 1;
        }
        if letter == "q" || letter == "Q" {
            result.push_str(&source);
        }
        if letter == "9" {
            let lyrics = bottles(99);
            result.push_str(&lyrics);
            result.push_str("\\n");
        }
        if letter == "H" || letter == "h" {
            result.push_str("Hello, world!\\n");
        }
    }
    write_file("output.txt", &result);
    println!("{}", total);
}`,
});

const greeting = 'Hello, world!\n';
const repeat = 'Q + 🌐\nq+';
export const hq9 = {
  pageid: 2392,
  revision: 417286,
  source: `import { readFile, writeFile } from "./common-library.mjs";\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file, write_file\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::{read_file, write_file};\n\n${programs.rust}\n`,
  },
  runs: [
    ['', '', 0],
    ['++ +', '', 3],
    ['hH', greeting.repeat(2), 0],
    [repeat, repeat.repeat(2), 2],
    ['HQ9+', `${greeting}HQ9+${song}\n`, 1],
  ].map(([source, output, total]) => ({
    files: { 'source.hq': source },
    written: { 'output.txt': output },
    stdout: `${total}\n`,
  })),
};
