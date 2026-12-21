import { menu } from './menu.mjs';

// readCharacter consumes one scalar. An empty string can only mean EOF,
// even at the start of a blank line or in the middle of binary-safe text.
const words = {
  pageid: 955,
  revision: 415883,
  javascript: String.raw`let count = 0;
let inside = 0;
let ch = readCharacter();
while (ch !== "") {
  if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
    inside = 0;
  } else if (inside === 0) {
    count++;
    inside = 1;
  }
  ch = readCharacter();
}
console.log(count);`,
  python: String.raw`words = 0
pending = 0
symbol = read_character()
while symbol != "":
    if symbol == "\n" or symbol == " " or symbol == "\t" or symbol == "\r":
        words += pending
        pending = 0
    else:
        pending = 1
    symbol = read_character()
print(words + pending)`,
  go: String.raw`func main() {
    total := 0
    start := 1
    c := utReadCharacter()
    for c != "" {
        if c == " " || c == "\t" || c == "\n" || c == "\r" {
            start = 1
        } else {
            total += start
            start = 0
        }
        c = utReadCharacter()
    }
    fmt.Println(total)
}`,
  rust: String.raw`fn main() {
    let mut count = 0;
    let mut width = 0;
    let mut letter = read_character();
    while letter != "" {
        if letter == "\t" || letter == " " || letter == "\r" || letter == "\n" {
            width = 0;
        } else {
            if width == 0 {
                count += 1;
            }
            width += 1;
        }
        letter = read_character();
    }
    println!("{}", count);
}`,
  runs: [
    { input: '', stdout: '0\n' },
    { input: ' \t\r\n\n', stdout: '0\n' },
    { input: 'one\ttwo\n\nthree\r\n🦊  e\u0301\n', stdout: '5\n' },
    { input: 'a\0b last', stdout: '2\n' },
  ],
};

function file(contents, stdout) {
  return {
    stdinFile: 'data/in.txt',
    files: { 'data/in.txt': contents },
    stdout,
  };
}

const characters = {
  pageid: 9350,
  revision: 416002,
  javascript: `let ch = readCharacter();
while (ch !== "") {
  console.log(ch);
  ch = readCharacter();
}`,
  python: `symbol = read_character()
while symbol != "":
    print(symbol)
    symbol = read_character()`,
  go: `func main() {
    current := utReadCharacter()
    for current != "" {
        fmt.Println(current)
        current = utReadCharacter()
    }
}`,
  rust: `fn main() {
    let mut scalar = read_character();
    while scalar != "" {
        println!("{}", scalar);
        scalar = read_character();
    }
}`,
  runs: [
    file('', ''),
    file('Aé終🦊e\u0301', 'A\né\n終\n🦊\ne\n\u0301\n'),
    file('\0\r\n\t', '\0\n\r\n\n\n\t\n'),
    file('𐐀', '𐐀\n'),
  ],
};

// Each reader consumes one line per call and prints its length in scalars.
// Retain at most the last CR to distinguish CRLF from an internal CR.
const lines = {
  pageid: 6833,
  revision: 416003,
  javascript: String.raw`function nextLine() {
  let size = 0;
  let cr = 0;
  let ch = readCharacter();
  while (ch !== "" && ch !== "\n") {
    size++;
    cr = 0;
    if (ch === "\r") {
      cr = 1;
    }
    ch = readCharacter();
  }
  if (ch === "\n") {
    console.log(size - cr);
    return 1;
  }
  if (size > 0) {
    console.log(size);
  }
  return 0;
}

let more = nextLine();
while (more === 1) {
  more = nextLine();
}`,
  python: String.raw`def line_width():
    width = 0
    previous = ""
    char = read_character()
    while char != "" and char != "\n":
        width += 1
        previous = char
        char = read_character()
    if char == "":
        if width > 0:
            print(width)
        return 0
    if previous == "\r":
        width -= 1
    print(width)
    return 1

active = line_width()
while active == 1:
    active = line_width()`,
  go: String.raw`func measure() int {
    n := 0
    pending := 0
    c := utReadCharacter()
    for c != "" && c != "\n" {
        n += pending
        pending = 0
        if c == "\r" {
            pending = 1
        } else {
            n++
        }
        c = utReadCharacter()
    }
    if c == "\n" {
        fmt.Println(n)
        return 1
    }
    n += pending
    if n > 0 {
        fmt.Println(n)
    }
    return 0
}

func main() {
    status := measure()
    for status == 1 {
        status = measure()
    }
}`,
  rust: String.raw`fn read_width() -> i64 {
    let mut count = 0;
    let mut trailing = 0;
    let mut symbol = read_character();
    while symbol != "\n" && symbol != "" {
        if symbol == "\r" {
            trailing = 1;
        } else {
            trailing = 0;
        }
        count += 1;
        symbol = read_character();
    }
    if symbol == "" {
        if count > 0 {
            println!("{}", count);
        }
        return 0;
    }
    println!("{}", count - trailing);
    return 1;
}

fn main() {
    let mut next = read_width();
    while next == 1 {
        next = read_width();
    }
}`,
  runs: [
    file('', ''),
    file('first\r\n\r\ncafé\nlast line', '5\n0\n4\n9\n'),
    file('\n\n', '0\n0\n'),
    file('a\r\rb\r\n🦊\0e\u0301\r', '4\n5\n'),
    file('\r\r\n', '1\n'),
  ],
};

export const characterTasks = [words, characters, lines, menu];
export function characterFixture({
  revision,
  javascript,
  python,
  go,
  rust,
  runs,
}) {
  return {
    revision,
    scope: 'priority',
    source: `import { readCharacter } from './common-library.mjs';\n\n${javascript}\n`,
    sources: {
      python: `from common_library import read_character\n\n${python}\n`,
      go: `package main\n\nimport "fmt"\n\n${go}\n`,
      rust: `mod common_library;\nuse common_library::read_character;\n\n${rust}\n`,
    },
    runs,
  };
}
