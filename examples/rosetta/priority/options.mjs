import { withText } from './strings.mjs';

// Parse just the argument vector. The command in the example is never run.
const sample = ['-v', '-n', '-z', '-w', '1', '192.168.1.2', '1-1000'];
const parsed =
  'flag v\nflag n\nflag z\nwait 1\noperand 192.168.1.2\noperand 1-1000\n';
const runs = [
  [sample, parsed],
  [['-vnzw1', ...sample.slice(5)], parsed],
  [
    ['-w', '-n', '--', '-z', 'two words', ''],
    'wait -n\noperand -z\noperand two words\noperand \n',
  ],
  [
    ['-', '🍏', '-v', '-q', '-w'],
    'operand -\noperand 🍏\nflag v\nunknown q\nmissing w\n',
  ],
  [[], ''],
].map(([args, stdout]) => ({ args, stdout }));

export const options = withText({
  pageid: 7581,
  revision: 420742,
  javascript: `const words = process.argv.slice(2);
let scanning = 1;
let i = 0;
while (i < words.length) {
  const word = words[i];
  i++;
  const length = ut_scalar_length(word);
  if (scanning === 0 || length < 2 || ut_scalar_at(word, 0) !== "-") {
    console.log(\`operand \${word}\`);
  } else if (word === "--") {
    scanning = 0;
  } else {
    let pos = 1;
    while (pos < length) {
      const key = ut_scalar_at(word, pos);
      pos++;
      if (key === "w") {
        if (pos < length) {
          const rest = ut_scalar_slice(word, pos, length);
          console.log(\`wait \${rest}\`);
          pos = length;
        } else if (i < words.length) {
          console.log(\`wait \${words[i]}\`);
          i++;
        } else {
          console.log("missing w");
        }
      } else if (key === "v" || key === "n" || key === "z") {
        console.log(\`flag \${key}\`);
      } else {
        console.log(\`unknown \${key}\`);
      }
    }
  }
}`,
  python: `arguments = sys.argv[1:]
pending = 0
ended = 0
for token in arguments:
    size = ut_scalar_length(token)
    if pending == 1:
        print(f"wait {token}")
        pending = 0
    elif ended == 1 or size < 2 or ut_scalar_at(token, 0) != "-":
        print(f"operand {token}")
    elif token == "--":
        ended = 1
    else:
        for index in range(1, size):
            option = ut_scalar_at(token, index)
            if option == "w":
                if index + 1 == size:
                    pending = 1
                else:
                    value = ut_scalar_slice(token, index + 1, size)
                    print(f"wait {value}")
                break
            if option == "n" or option == "z" or option == "v":
                print(f"flag {option}")
            else:
                print(f"unknown {option}")
if pending == 1:
    print("missing w")`,
  go: `func main() {
    items := os.Args[1:]
    mode := 0
    for _, item := range items {
        width := ut_scalar_length(item)
        if mode == 1 {
            fmt.Println(fmt.Sprintf("wait %v", item))
            mode = 0
        } else if mode == 2 || width < 2 || ut_scalar_at(item, 0) != "-" {
            fmt.Println(fmt.Sprintf("operand %v", item))
        } else if item == "--" {
            mode = 2
        } else {
            cursor := 1
            for cursor < width {
                ch := ut_scalar_at(item, cursor)
                cursor++
                if ch == "v" || ch == "n" || ch == "z" {
                    fmt.Println(fmt.Sprintf("flag %v", ch))
                } else if ch != "w" {
                    fmt.Println(fmt.Sprintf("unknown %v", ch))
                } else if cursor == width {
                    mode = 1
                } else {
                    arg := ut_scalar_slice(item, cursor, width)
                    fmt.Println(fmt.Sprintf("wait %v", arg))
                    cursor = width
                }
            }
        }
    }
    if mode == 1 {
        fmt.Println("missing w")
    }
}`,
  rust: `fn main() {
    let params = std::env::args().skip(1).collect::<Vec<String>>();
    let mut flags = 1;
    let mut offset: i64 = 0;
    let count = params.len() as i64;
    while offset < count {
        let part = params[offset as usize].clone();
        let limit = ut_scalar_length(&part);
        if flags == 1 && part == "--" {
            flags = 0;
        } else if flags == 1 && limit > 1 && ut_scalar_at(&part, 0) == "-" {
            for j in 1..limit {
                let name = ut_scalar_at(&part, j);
                if name == "w" {
                    if j + 1 < limit {
                        let amount = ut_scalar_slice(&part, j + 1, limit);
                        println!("{}", format!("wait {}", amount));
                    } else if offset + 1 < count {
                        offset += 1;
                        println!("{}", format!("wait {}", params[offset as usize]));
                    } else {
                        println!("{}", "missing w");
                    }
                    break;
                }
                if name == "n" || name == "z" || name == "v" {
                    println!("{}", format!("flag {}", name));
                } else {
                    println!("{}", format!("unknown {}", name));
                }
            }
        } else {
            println!("{}", format!("operand {}", part));
        }
        offset += 1;
    }
}`,
});

export function optionFixture(task) {
  return {
    revision: task.revision,
    scope: 'priority',
    source: `${task.javascript}\n`,
    sources: {
      python: `import sys\n\n${task.python}\n`,
      go: `package main\n\nimport (\n    "fmt"\n    "os"\n)\n\n${task.go}\n`,
      rust: `${task.rust}\n`,
    },
    runs: task.runs ?? runs,
  };
}
