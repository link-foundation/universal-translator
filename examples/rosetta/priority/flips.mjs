// Fix the last column's initial flip to zero. Complementing all six
// switches yields the same board, so five bits span every reachable start.
const prompt = 'Flip 1 2 3 A B C or q to quit';
const header = '  ABC   ABC target';
const won = 'Solved';
const commands = ['1', '2', '3', 'A', 'B', 'C'];
const zeros = '0, 0, 0, 0, 0, 0, 0, 0, 0';

// Build the transcript by toggling sets of cell indices. The programs use
// row and column arithmetic instead.
function example(target, mask, actions) {
  const values = [...target, ...mask].map(Number);
  const grid = [...target];
  const lines = [];
  const groups = ['012', '345', '678', '036', '147', '258'];
  function flip(group) {
    for (const cell of groups[group]) {
      grid[cell] = grid[cell] === '0' ? '1' : '0';
    }
  }
  for (const [i, bit] of [...mask].entries()) {
    if (bit === '1') {
      flip(i);
    }
  }
  if (grid.join('') === target) {
    flip(0);
  }
  let count = 0;
  let next = 0;
  for (;;) {
    lines.push(`Moves ${count}`, header);
    for (let i = 0; i < 3; i++) {
      const left = grid.slice(i * 3, i * 3 + 3).join('');
      const right = target.slice(i * 3, i * 3 + 3);
      lines.push(`${i + 1} ${left}   ${right}`);
    }
    if (grid.join('') === target) {
      lines.push(won);
      break;
    }
    lines.push(prompt);
    const action = actions[next++];
    if (!action || action === 'q') {
      break;
    }
    const choice = commands.indexOf(action);
    if (choice === -1) {
      lines.push('Invalid move');
    } else {
      flip(choice);
      count++;
    }
  }
  return {
    input: [...actions].map((x) => `${x}\n`).join(''),
    randomDraws: { bound: 2, values },
    stdout: `${lines.join('\n')}\n`,
  };
}

export const flips = {
  pageid: 9651,
  revision: 420962,
  runs: [
    example('110001101', '01001', '2B'),
    example('100101001', '11111', 'C'),
    example('010011110', '00000', '?33AABBCC1'),
    example('001001111', '11010', '1q'),
    example('111000101', '00001', ''),
  ],
  javascript: `const target = [${zeros}];
const current = [${zeros}];
const mask = [0, 0, 0, 0, 0, 0];
for (let i = 0; i < 9; i++) target[i] = Math.floor(Math.random() * 2);
let changes = 0;
for (let i = 0; i < 5; i++) {
  mask[i] = Math.floor(Math.random() * 2);
  changes += mask[i];
}
if (changes === 0) mask[0] = 1;
for (let row = 0; row < 3; row++) {
  for (let col = 0; col < 3; col++) {
    const cell = row * 3 + col;
    current[cell] = (target[cell] + mask[row] + mask[col + 3]) % 2;
  }
}
let moves = 0;
let active = 1;
while (active === 1) {
  console.log(\`Moves \${moves}\`);
  console.log("${header}");
  let different = 0;
  for (let row = 0; row < 3; row++) {
    const a = row * 3;
    const b = a + 1;
    const c = a + 2;
    const n = row + 1;
    console.log(\`\${n} \${current[a]}\${current[b]}\${current[c]}   \${target[a]}\${target[b]}\${target[c]}\`);
  }
  for (let k = 0; k < 9; k++) {
    if (current[k] !== target[k]) different++;
  }
  if (different === 0) {
    console.log("${won}");
    active = 0;
  } else {
    console.log("${prompt}");
    const action = readLine();
    let start = -1;
    let stride = 1;
    if (action === "1") start = 0;
    if (action === "2") start = 3;
    if (action === "3") start = 6;
    if (action === "A") { start = 0; stride = 3; }
    if (action === "B") { start = 1; stride = 3; }
    if (action === "C") { start = 2; stride = 3; }
    if (start >= 0) {
      for (let j = 0; j < 3; j++) {
        const pos = start + stride * j;
        current[pos] = 1 - current[pos];
      }
      moves++;
    } else if (action === "q" || action === "") {
      active = 0;
    } else {
      console.log("Invalid move");
    }
  }
}`,
  python: `goal = [${zeros}]
board = [${zeros}]
for i in range(9):
    goal[i] = randrange(2)
    board[i] = goal[i]
changed = 0
for k in range(5):
    if randrange(2) == 1:
        changed = 1
        for j in range(3):
            index = k * 3 + j
            if k >= 3:
                index = k - 3 + j * 3
            board[index] = 1 - board[index]
if changed == 0:
    for j in range(3):
        board[j] = 1 - board[j]
score = 0
running = 1
while running == 1:
    print(f"Moves {score}")
    print("${header}")
    correct = 0
    for i in range(3):
        left = ""
        right = ""
        for j in range(3):
            index = i * 3 + j
            left = f"{left}{board[index]}"
            right = f"{right}{goal[index]}"
            if board[index] == goal[index]:
                correct += 1
        number = i + 1
        print(f"{number} {left}   {right}")
    if correct == 9:
        print("${won}")
        running = 0
    else:
        print("${prompt}")
        reply = read_line()
        row = -1
        col = -1
        if reply == "1":
            row = 0
        if reply == "2":
            row = 1
        if reply == "3":
            row = 2
        if reply == "A":
            col = 0
        if reply == "B":
            col = 1
        if reply == "C":
            col = 2
        if reply == "" or reply == "q":
            running = 0
        else:
            if row == -1 and col == -1:
                print("Invalid move")
            else:
                score += 1
                for y in range(3):
                    for x in range(3):
                        if y == row or x == col:
                            index = y * 3 + x
                            board[index] = 1 - board[index]`,
  go: `func main() {
    target := []int{${zeros}}
    position := []int{${zeros}}
    for n := 0; n < 9; n++ {
        target[n] = ut_random_below(2)
    }
    flips := []int{0, 0, 0, 0, 0, 0}
    total := 0
    for n := 0; n < 5; n++ {
        flips[n] = ut_random_below(2)
        total += flips[n]
    }
    if total == 0 {
        flips[0] = 1
    }
    turns := 0
    active := 1
    for active == 1 {
        fmt.Println(fmt.Sprintf("Moves %v", turns))
        fmt.Println("${header}")
        matched := 1
        for y := 0; y < 3; y++ {
            for x := 0; x < 3; x++ {
                k := 3 * y + x
                position[k] = target[k]
                if flips[y] != flips[3+x] {
                    position[k] = 1 - position[k]
                    matched = 0
                }
            }
            first := 3 * y
            second := first + 1
            last := first + 2
            label := y + 1
            fmt.Println(fmt.Sprintf("%v %v%v%v   %v%v%v", label, position[first], position[second], position[last], target[first], target[second], target[last]))
        }
        if matched == 1 {
            fmt.Println("${won}")
            active = 0
        } else {
            fmt.Println("${prompt}")
            key := utReadLine()
            bit := -1
            if key == "1" { bit = 0 }
            if key == "2" { bit = 1 }
            if key == "3" { bit = 2 }
            if key == "A" { bit = 3 }
            if key == "B" { bit = 4 }
            if key == "C" { bit = 5 }
            if bit >= 0 {
                flips[bit] = 1 - flips[bit]
                turns++
            } else if key == "" || key == "q" {
                active = 0
            } else {
                fmt.Println("Invalid move")
            }
        }
    }
}`,
  rust: `fn main() {
    let mut goal = vec![${zeros}];
    let mut grid = vec![${zeros}];
    for cell in 0..9 {
        goal[cell as usize] = ut_random_below(2);
        grid[cell as usize] = goal[cell as usize];
    }
    let mut applied = 0;
    for line in 0..5 {
        let toss = ut_random_below(2);
        if toss == 1 {
            applied += 1;
            for step in 0..3 {
                let mut spot = line * 3 + step;
                if line > 2 {
                    spot = step * 3 + line - 3;
                }
                grid[spot as usize] = 1 - grid[spot as usize];
            }
        }
    }
    if applied == 0 {
        for idx in 0..3 {
            grid[idx as usize] = 1 - grid[idx as usize];
        }
    }
    let mut playing = 1;
    let mut moves = 0;
    while playing == 1 {
        println!("Moves {}", moves);
        println!("${header}");
        let mut errors = 0;
        for i in 0..9 {
            if grid[i as usize] != goal[i as usize] {
                errors += 1;
            }
        }
        for y in 0..3 {
            let a = 3 * y;
            let b = a + 1;
            let c = b + 1;
            let row = y + 1;
            println!("{} {}{}{}   {}{}{}", row, grid[a as usize], grid[b as usize], grid[c as usize], goal[a as usize], goal[b as usize], goal[c as usize]);
        }
        if errors == 0 {
            playing = 0;
            println!("${won}");
        } else {
            println!("${prompt}");
            let key = read_line();
            let mut offset = -1;
            let mut step = 3;
            if key == "A" { offset = 0; }
            if key == "B" { offset = 1; }
            if key == "C" { offset = 2; }
            if key == "1" { offset = 0; step = 1; }
            if key == "2" { offset = 3; step = 1; }
            if key == "3" { offset = 6; step = 1; }
            if key == "q" || key == "" {
                playing = 0;
            } else if offset < 0 {
                println!("Invalid move");
            } else {
                moves += 1;
                for i in 0..3 {
                    let k = offset + step * i;
                    grid[k as usize] = 1 - grid[k as usize];
                }
            }
        }
    }
}`,
};
