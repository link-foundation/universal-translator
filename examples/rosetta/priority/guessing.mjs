import { rockPaperScissors } from './rock-paper-scissors.mjs';
import { madLibs } from './mad-libs.mjs';
import { bulls, bullsPlayer } from './bulls.mjs';
import { pairOrder } from './pair-order.mjs';
import { flips } from './flips.mjs';
import { ladder } from './ladder.mjs';
import { pig, pigPlayer } from './pig.mjs';
import { penney } from './penney.mjs';
import { nim, twentyOne } from './take-away.mjs';
import { reversalGame } from './number-reversal.mjs';
import { magicBall } from './magic-ball.mjs';
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };

// Read one line without treating an empty line as EOF. Allow one extra
// character for the carriage return in a CRLF terminator.
// Return -1 at EOF with no input, and 0 for an invalid response.
function readers(first, last, width) {
  return {
    javascript: `function readGuess() {
  let text = "";
  let size = 0;
  let c = readCharacter();
  while (c !== "" && c !== "\\n") {
    if (size < ${width}) {
      text = \`\${text}\${c}\`;
    }
    size++;
    c = readCharacter();
  }
  if (size === 0 && c === "") {
    return -1;
  }
  if (size > ${width}) {
    return 0;
  }
  for (let n = ${first}; n < ${last + 1}; n++) {
    if (text === \`\${n}\` || (c === "\\n" && text === \`\${n}\\r\`)) {
      return n;
    }
  }
  return 0;
}`,
    python: `def read_guess():
    symbol = read_character()
    if symbol == "":
        return -1
    line = ""
    count = 0
    while symbol != "\\n" and symbol != "":
        count += 1
        if count <= ${width}:
            line = f"{line}{symbol}"
        symbol = read_character()
    if count <= ${width}:
        for i in range(${last}, ${first - 1}, -1):
            if line == f"{i}" or (symbol == "\\n" and line == f"{i}\\r"):
                return i
    return 0`,
    go: `func readGuess() int {
    ch := utReadCharacter()
    if ch == "" {
        return -1
    }
    word := ""
    width := 0
    for ch != "" && ch != "\\n" {
        if width < ${width} {
            word = fmt.Sprintf("%s%s", word, ch)
        }
        width++
        ch = utReadCharacter()
    }
    n := ${first}
    for n <= ${last} && width <= ${width} {
        if word == fmt.Sprintf("%d", n) || (ch == "\\n" && word == fmt.Sprintf("%d\\r", n)) {
            return n
        }
        n++
    }
    return 0
}`,
    rust: `fn read_guess() -> i64 {
    let mut symbol = read_character();
    let mut value = String::new();
    let mut length = 0;
    while symbol != "" && symbol != "\\n" {
        length += 1;
        if length < ${width + 1} {
            value = format!("{}{}", value, symbol);
        }
        symbol = read_character();
    }
    if symbol == "" && length == 0 {
        return -1;
    }
    if length <= ${width} {
        let mut candidate = ${last};
        while candidate > ${first - 1} {
            if value == format!("{}", candidate) || (symbol == "\\n" && value == format!("{}\\r", candidate)) {
                return candidate;
            }
            candidate -= 1;
        }
    }
    return 0;
}`,
  };
}

const prompt = 'Guess 1 to 10:\n';
function session(secret, input, stdout) {
  return { input, randomDraws: { bound: 10, values: [secret - 1] }, stdout };
}

const guess = {
  pageid: 6102,
  revision: 419916,
  javascript: `const secret = 1 + Math.floor(Math.random() * 10);
console.log("Guess 1 to 10:");
let guess = readGuess();
while (guess >= 0 && guess !== secret) {
  console.log("Guess 1 to 10:");
  guess = readGuess();
}
if (guess === secret) {
  console.log("Well guessed!");
}`,
  python: `target = randrange(10) + 1
playing = 1
while playing == 1:
    print("Guess 1 to 10:")
    attempt = read_guess()
    if attempt == target:
        print("Well guessed!")
        playing = 0
    elif attempt < 0:
        playing = 0`,
  go: `func main() {
    answer := ut_random_below(10) + 1
    value := 0
    for value != answer && value != -1 {
        fmt.Println("Guess 1 to 10:")
        value = readGuess()
    }
    if value == answer {
        fmt.Println("Well guessed!")
    }
}`,
  rust: `fn main() {
    let secret = 1 + ut_random_below(10);
    let mut number = 0;
    while number >= 0 && number != secret {
        println!("Guess 1 to 10:");
        number = read_guess();
    }
    if number > 0 {
        println!("Well guessed!");
    }
}`,
  runs: [
    session(1, '1\n7\n', `${prompt}Well guessed!\n`),
    session(10, '7\n0\n10\r\n', `${prompt.repeat(3)}Well guessed!\n`),
    session(6, '9\n6', `${prompt.repeat(2)}Well guessed!\n`),
    session(3, '4\n', prompt.repeat(2)),
  ],
};

const feedback = {
  pageid: 6114,
  revision: 419983,
  javascript: `const answer = Math.floor(Math.random() * 10) + 1;
let running = 1;
while (running === 1) {
  console.log("Guess 1 to 10:");
  const value = readGuess();
  if (value < 0) {
    running = 0;
  } else if (value === 0) {
    console.log("Invalid");
  } else if (value > answer) {
    console.log("Too high");
  } else if (value < answer) {
    console.log("Too low");
  } else {
    console.log("Correct");
    running = 0;
  }
}`,
  python: `secret = 1 + randrange(10)
print("Guess 1 to 10:")
number = read_guess()
while number != secret and number >= 0:
    if number == 0:
        print("Invalid")
    elif number < secret:
        print("Too low")
    else:
        print("Too high")
    print("Guess 1 to 10:")
    number = read_guess()
if number == secret:
    print("Correct")`,
  go: `func main() {
    target := 1 + ut_random_below(10)
    guess := 0
    for guess >= 0 && guess != target {
        fmt.Println("Guess 1 to 10:")
        guess = readGuess()
        if guess == target {
            fmt.Println("Correct")
        } else if guess > target {
            fmt.Println("Too high")
        } else if guess > 0 {
            fmt.Println("Too low")
        } else if guess == 0 {
            fmt.Println("Invalid")
        }
    }
}`,
  rust: `fn main() {
    let number = ut_random_below(10) + 1;
    let mut playing = 1;
    while playing == 1 {
        println!("Guess 1 to 10:");
        let value = read_guess();
        if value == number {
            println!("Correct");
            playing = 0;
        } else if value == -1 {
            playing = 0;
        } else if value == 0 {
            println!("Invalid");
        } else if value < number {
            println!("Too low");
        } else {
            println!("Too high");
        }
    }
}`,
  runs: [
    session(
      4,
      '10\n1\n4\r\n',
      `${prompt}Too high\n${prompt}Too low\n${prompt}Correct\n`
    ),
    session(
      10,
      '0\n\nx\n11\n10\r7\n10',
      `${`${prompt}Invalid\n`.repeat(5) + prompt}Correct\n`
    ),
    session(1, '1\n', `${prompt}Correct\n`),
    session(7, '🦊\n', `${prompt}Invalid\n${prompt}`),
  ],
};

// Scores describe the player's last guess. The closed interval contains
// exactly the integers still possible after every consistent response.
const score = 'High, low or equal?\n';
const player = {
  pageid: 6116,
  revision: 412553,
  javascript: `let first = 1;
let last = 100;
while (first <= last) {
  const guess = first + Math.floor((last - first) / 2);
  console.log(guess);
  console.log("High, low or equal?");
  const answer = readLine();
  if (answer === "high") {
    last = guess - 1;
  } else if (answer === "low") {
    first = guess + 1;
  } else if (answer === "" || answer === "equal") {
    first = last + 1;
  }
}`,
  python: `low = 1
high = 100
done = 0
while low <= high and done == 0:
    number = (low + high) // 2
    print(number)
    print("High, low or equal?")
    reply = read_line()
    if reply == "low":
        low = number + 1
    elif reply == "high":
        high = number - 1
    elif reply == "equal" or reply == "":
        done = 1`,
  go: `func main() {
    start := 1
    end := 101
    for start < end {
        mid := (end + start - 1) / 2
        fmt.Println(mid)
        fmt.Println("High, low or equal?")
        result := utReadLine()
        if result == "high" {
            end = mid
        } else if result == "low" {
            start = mid + 1
        } else if result == "equal" || result == "" {
            start = end
        }
    }
}`,
  rust: `fn main() {
    let mut lower = 1;
    let mut upper = 100;
    while lower <= upper {
        let middle = (lower + upper) / 2;
        println!("{}", middle);
        println!("High, low or equal?");
        let score = read_line();
        if score == "equal" || score == "" {
            upper = 0;
        } else if score == "low" {
            lower = middle + 1;
        } else if score == "high" {
            upper = middle - 1;
        }
    }
}`,
  runs: [
    ['equal', [50]],
    ['high\nhigh\nhigh\nhigh\nhigh\nequal\n', [50, 25, 12, 6, 3, 1]],
    ['low\nlow\nlow\nlow\nlow\nlow\nequal\n', [50, 75, 88, 94, 97, 99, 100]],
    ['low\nhigh\n?\nlow\nequal\n', [50, 75, 62, 62, 68]],
    ['', [50]],
  ].map(([input, guesses]) => ({
    input,
    stdout: guesses.map((n) => `${n}\n${score}`).join(''),
  })),
};

export const games = [
  madLibs,
  guess,
  feedback,
  player,
  bulls,
  bullsPlayer,
  magicBall,
  rockPaperScissors,
  reversalGame,
  nim,
  twentyOne,
  penney,
  pairOrder,
  flips,
  ladder,
  pig,
  pigPlayer,
];

function gameSource(task, language) {
  const random = task.runs.some((run) => run.randomDraws !== undefined);
  const characters = [bulls, guess, feedback, reversalGame].includes(task);
  const read = characters ? 'read_character' : 'read_line';
  const lines = [];
  if (language === 'go') {
    lines.push('package main\n\nimport "fmt"');
    if (random) {
      lines.push('import "math/rand"');
    }
  } else if (!task.automated) {
    const name = characters ? 'readCharacter' : 'readLine';
    const imports = {
      javascript: `import { ${name} } from './common-library.mjs';`,
      python: `from common_library import ${read}`,
      rust: `mod common_library;\nuse common_library::${read};`,
    };
    lines.push(imports[language]);
  }
  if (language === 'python' && random) {
    lines.push('from random import randrange');
  }
  if (random) {
    if (language === 'go' || language === 'rust') {
      lines.push(
        '',
        '// Universal Translator bounded random operation: ut_random_below',
        runtime[language].RandomBelow.replaceAll('@NAME@', 'ut_random_below')
      );
    }
  }
  if (characters) {
    const guesses = task === bulls ? readers(1234, 9876, 5) : readers(1, 10, 3);
    lines.push('', guesses[language]);
  }
  return [...lines, '', task[language], ''].join('\n');
}

export function gameFixture(task) {
  return {
    revision: task.revision,
    scope: 'priority',
    source: gameSource(task, 'javascript'),
    sources: {
      python: gameSource(task, 'python'),
      go: gameSource(task, 'go'),
      rust: gameSource(task, 'rust'),
    },
    runs: task.runs,
  };
}
