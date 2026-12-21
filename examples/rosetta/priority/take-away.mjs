// Both games end at a target. Nim counts down to zero, 21 counts up.
// Keep the prompts and scoring rules in the generated programs themselves.
function play(nim) {
  const start = nim ? 12 : 0;
  const goal = nim ? 0 : 21;
  const sign = nim ? '-' : '+';
  const prompt = nim ? 'Take 1, 2 or 3 (q quits)' : 'Add 1, 2 or 3 (q quits)';
  const label = nim ? 'Tokens' : 'Total';
  const reply = nim ? '4 - move' : '(21 - total) % 4';
  const opening = `You start. ${label} ${start}`;
  const invalid = 'Invalid move';
  return {
    javascript: `let total = ${start};
console.log("${opening}");
let active = 1;
while (active === 1) {
  console.log("${prompt}");
  const choice = readLine();
  let move = 0;
  if (choice === "1") move = 1;
  if (choice === "2") move = 2;
  if (choice === "3") move = 3;
  if (choice === "q" || choice === "") {
    active = 0;
  } else if (move === 0 || ${nim ? 'move > total' : 'total + move > 21'}) {
    console.log("${invalid}");
  } else {
    total ${sign}= move;
    console.log(\`You \${move}. ${label} \${total}\`);
    if (total === ${goal}) {
      console.log("You win");
      active = 0;
    } else {
      let other = ${reply};${nim ? '' : '\n      if (other === 0) other = 1;'}
      total ${sign}= other;
      console.log(\`Computer \${other}. ${label} \${total}\`);
      if (total === ${goal}) {
        console.log("Computer wins");
        active = 0;
      }
    }
  }
}`,
    python: `total = ${start}
print("${opening}")
playing = 1
while playing == 1:
    print("${prompt}")
    line = read_line()
    move = 0
    if line == "1":
        move = 1
    elif line == "2":
        move = 2
    elif line == "3":
        move = 3
    if line == "q" or line == "":
        playing = 0
    elif move < 1 or move > ${nim ? 'total' : '21 - total'}:
        print("${invalid}")
    else:
        total ${sign}= move
        print(f"You {move}. ${label} {total}")
        if total != ${goal}:
            cpu = ${reply}${nim ? '' : '\n            if cpu == 0:\n                cpu = 1'}
            total ${sign}= cpu
            print(f"Computer {cpu}. ${label} {total}")
            if total == ${goal}:
                print("Computer wins")
                playing = 0
        else:
            print("You win")
            playing = 0`,
    go: `func main() {
    total := ${start}
    fmt.Println("${opening}")
    turn := 1
    for turn == 1 {
        fmt.Println("${prompt}")
        input := utReadLine()
        move := 0
        if input == "3" {
            move = 3
        } else if input == "2" {
            move = 2
        } else if input == "1" {
            move = 1
        }
        if input == "" || input == "q" {
            turn = 0
        } else if move == 0 || ${nim ? 'total < move' : 'move + total > 21'} {
            fmt.Println("${invalid}")
        } else {
            total ${sign}= move
            fmt.Println(fmt.Sprintf("You %v. ${label} %v", move, total))
            if total == ${goal} {
                fmt.Println("You win")
                turn = 0
            } else {
                answer := ${reply}${nim ? '' : '\n                if answer < 1 {\n                    answer = 1\n                }'}
                total ${sign}= answer
                fmt.Println(fmt.Sprintf("Computer %v. ${label} %v", answer, total))
                if total == ${goal} {
                    fmt.Println("Computer wins")
                    turn = 0
                }
            }
        }
    }
}`,
    rust: `fn main() {
    let mut total = ${start};
    println!("${opening}");
    let mut running = 1;
    while running == 1 {
        println!("${prompt}");
        let command = read_line();
        let mut move_size = 0;
        if command == "1" {
            move_size = 1;
        }
        if command == "2" {
            move_size = 2;
        }
        if command == "3" {
            move_size = 3;
        }
        if command == "" || command == "q" {
            running = 0;
        } else if move_size == 0 || ${nim ? 'move_size > total' : 'move_size > 21 - total'} {
            println!("${invalid}");
        } else {
            total ${sign}= move_size;
            println!("You {}. ${label} {}", move_size, total);
            if total == ${goal} {
                println!("You win");
                running = 0;
            } else {
                let ${nim ? 'reply = 4 - move_size;' : 'mut reply = (21 - total) % 4;\n                if reply == 0 {\n                    reply = 1;\n                }'}
                total ${sign}= reply;
                println!("Computer {}. ${label} {}", reply, total);
                if total == ${goal} {
                    println!("Computer wins");
                    running = 0;
                }
            }
        }
    }
}`,
  };
}

// The fixture specifies both sides of each complete game explicitly.
function transcript(start, moves) {
  const nim = start === 12;
  const label = nim ? 'Tokens' : 'Total';
  const prompt = nim ? 'Take' : 'Add';
  const input = [];
  const output = [`You start. ${label} ${start}`];
  let total = start;
  for (const [command, response] of moves) {
    output.push(`${prompt} 1, 2 or 3 (q quits)`);
    input.push(command);
    if (response === 'invalid') {
      output.push('Invalid move');
    } else if (command !== 'q' && command !== '') {
      total += nim ? -command : command;
      output.push(`You ${command}. ${label} ${total}`);
      if (response) {
        total += nim ? -response : response;
        output.push(`Computer ${response}. ${label} ${total}`);
      }
      if (total === (nim ? 0 : 21)) {
        output.push(response ? 'Computer wins' : 'You win');
      }
    }
  }
  return { input: input.join('\n'), stdout: `${output.join('\n')}\n` };
}

export const nim = {
  pageid: 12312,
  revision: 417484,
  ...play(true),
  runs: [
    transcript(12, [
      [4, 'invalid'],
      [1, 3],
      ['02', 'invalid'],
      [2, 2],
      [3, 1],
    ]),
    transcript(12, [[3, 1], ['']]),
  ],
};

export const twentyOne = {
  pageid: 12055,
  revision: 420192,
  ...play(false),
  runs: [
    transcript(0, [
      [0, 'invalid'],
      [2, 3],
      [3, 1],
      [1, 3],
      [2, 2],
      [2, 2],
    ]),
    transcript(0, [
      [1, 1],
      [3, 1],
      [3, 1],
      [3, 1],
      [3, 1],
      [4, 'invalid'],
      [3],
    ]),
    transcript(0, [['oops', 'invalid'], [2, 3], [1, 3], [1, 3], [1, 3], ['q']]),
  ],
};
