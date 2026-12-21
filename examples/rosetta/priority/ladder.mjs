// A 30-square board. A roll beyond the finish leaves the token in place.
// No destination starts another jump.
const guide =
  'Finish 30 exactly. Ladders 3-14 8-20 17-28. Snakes 12-4 23-10 29-19.';
const prompt = 'r roll, q quit';
const jumps = new Map([
  [3, 14],
  [8, 20],
  [17, 28],
  [12, 4],
  [23, 10],
  [29, 19],
]);
const board = Array.from({ length: 31 }, (_, i) => jumps.get(i) ?? i).join(
  ', '
);

function game(seed) {
  const values = [];
  const commands = [];
  const lines = [guide];
  let state = seed;
  const tokens = [0, 0];
  for (let turn = 0; turn < 200; turn++) {
    const current = turn % 2;
    if (current === 0) {
      lines.push(prompt);
      commands.push('r');
    }
    state = (state * 48271) % 2147483647;
    const face = (state % 6) + 1;
    values.push(face - 1);
    const square = tokens[current] + face;
    const destination =
      square > 30 ? tokens[current] : (jumps.get(square) ?? square);
    const player = current + 1;
    lines.push(
      `Player ${player} rolls ${face} from ${tokens[current]} to ${destination}`
    );
    tokens[current] = destination;
    if (destination === 30) {
      lines.push(`Player ${player} wins`);
      return {
        input: `${commands.join('\n')}\n`,
        randomDraws: { bound: 6, values },
        stdout: `${lines.join('\n')}\n`,
      };
    }
  }
  throw new Error('Unfinished example');
}

export const ladder = {
  pageid: 11500,
  revision: 413032,
  runs: [
    game(6),
    game(20),
    {
      input: 'x\nq\n',
      stdout: `${guide}\n${prompt}\nInvalid action\n${prompt}\n`,
    },
    {
      input: '',
      stdout: `${guide}\n${prompt}\n`,
    },
  ],
  javascript: `const board = [${board}];
const scores = [0, 0];
let side = 0;
let active = 1;
console.log("${guide}");
while (active === 1) {
  let play = 1;
  if (side === 0) {
    console.log("${prompt}");
    const command = readLine();
    if (command !== "r") {
      play = 0;
      if (command === "" || command === "q") {
        active = 0;
      } else {
        console.log("Invalid action");
      }
    }
  }
  if (play === 1) {
    const roll = Math.floor(Math.random() * 6) + 1;
    const start = scores[side];
    if (start + roll <= 30) scores[side] = board[start + roll];
    const player = side + 1;
    console.log(\`Player \${player} rolls \${roll} from \${start} to \${scores[side]}\`);
    if (scores[side] === 30) {
      console.log(\`Player \${player} wins\`);
      active = 0;
    }
    side = 1 - side;
  }
}`,
  python: `squares = [${board}]
positions = [0, 0]
print("${guide}")
running = 1
while running == 1:
    print("${prompt}")
    action = read_line()
    if action == "q" or action == "":
        running = 0
    else:
        if action != "r":
            print("Invalid action")
        else:
            i = 0
            while i < 2 and running == 1:
                face = randrange(6) + 1
                old = positions[i]
                target = old + face
                if target < 31:
                    positions[i] = squares[target]
                player = i + 1
                print(f"Player {player} rolls {face} from {old} to {positions[i]}")
                if positions[i] == 30:
                    print(f"Player {player} wins")
                    running = 0
                i += 1`,
  go: `func main() {
    jumps := []int{${board}}
    tokens := []int{0, 0}
    fmt.Println("${guide}")
    active := 1
    player := 1
    for active == 1 {
        permit := 1
        if player == 1 {
            fmt.Println("${prompt}")
            reply := utReadLine()
            if reply == "q" || reply == "" {
                active = 0
                permit = 0
            } else if reply != "r" {
                fmt.Println("Invalid action")
                permit = 0
            }
        }
        if permit == 1 {
            slot := player - 1
            old := tokens[slot]
            face := ut_random_below(6) + 1
            moved := old
            if old + face <= 30 {
                moved = jumps[old + face]
            }
            fmt.Println(fmt.Sprintf("Player %v rolls %v from %v to %v", player, face, old, moved))
            tokens[slot] = moved
            if moved == 30 {
                fmt.Println(fmt.Sprintf("Player %v wins", player))
                active = 0
            }
            player = 3 - player
        }
    }
}`,
  rust: `fn main() {
    let board = vec![${board}];
    println!("${guide}");
    let mut human = 0;
    let mut machine = 0;
    let mut alive = 1;
    while alive == 1 {
        println!("${prompt}");
        let choice = read_line();
        if choice == "r" {
            let die = ut_random_below(6) + 1;
            let previous = human;
            if human + die <= 30 {
                human = board[(human + die) as usize];
            }
            println!("Player 1 rolls {} from {} to {}", die, previous, human);
            if human == 30 {
                println!("Player 1 wins");
                alive = 0;
            } else {
                let roll = ut_random_below(6) + 1;
                let origin = machine;
                if machine + roll <= 30 {
                    machine = board[(machine + roll) as usize];
                }
                println!("Player 2 rolls {} from {} to {}", roll, origin, machine);
                if machine == 30 {
                    println!("Player 2 wins");
                    alive = 0;
                }
            }
        } else if choice == "" || choice == "q" {
            alive = 0;
        } else {
            println!("Invalid action");
        }
    }
}`,
};
