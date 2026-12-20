import assert from 'node:assert/strict';

const prompt = 'r roll, h hold, q quit';
const strategies = 'Player 1 holds at 15, player 2 at 20. Both hold to win.';
const games = 6;

// The replay oracle banks one turn at a time. Neither the draw sequence
// nor the commands used by this driver appear in the translated programs.
function replay(commands, seed) {
  const values = [];
  const output = [];
  const interactive = commands !== undefined;
  let index = 0;
  let state = seed;
  let first = 0;
  let low = 0;
  function roll() {
    assert.ok(values.length < 1000);
    state = (state * 48271) % 2147483647;
    const value = interactive ? commands[index - 1] - 1 : state % 6;
    values.push(value);
    return value + 1;
  }
  function playTurn(scores, turn, show) {
    let pot = 0;
    while (true) {
      let hold;
      if (interactive) {
        output.push(
          `Player ${turn + 1} score ${scores[turn]} turn ${pot}`,
          prompt
        );
        const action = commands[index++];
        if (action === undefined || action === 'q') {
          return false;
        }
        if (action === 'h') {
          hold = true;
        } else if (typeof action !== 'number') {
          output.push('Invalid action');
          continue;
        }
      } else {
        hold = pot >= Math.min([15, 20][turn], 100 - scores[turn]);
      }
      if (hold) {
        scores[turn] += pot;
        if (show) {
          output.push(`Player ${turn + 1} holds ${pot} score ${scores[turn]}`);
        }
        break;
      }
      const face = roll();
      if (show) {
        output.push(`Player ${turn + 1} rolls ${face}`);
      }
      if (face === 1) {
        break;
      }
      pot += face;
    }
    return true;
  }
  if (!interactive) {
    output.push(strategies);
  }
  series: for (let game = 0; game < (interactive ? 1 : games); game++) {
    const scores = [0, 0];
    let turn = game % 2;
    const show = interactive || game === 0;
    while (true) {
      if (!playTurn(scores, turn, show)) {
        break series;
      }
      if (scores[turn] >= 100) {
        break;
      }
      turn = 1 - turn;
    }
    output.push(`Player ${turn + 1} wins`);
    if (turn === game % 2) {
      first++;
    }
    if (turn === 0) {
      low++;
    }
  }
  if (!interactive) {
    output.push(
      `First wins ${first}. Hold 15 wins ${low}. Hold 20 wins ${games - low}.`
    );
  }
  return {
    input: interactive
      ? commands.map((s) => (typeof s === 'number' ? 'r' : s)).join('\n')
      : '',
    randomDraws: { bound: 6, values },
    stdout: `${output.join('\n')}\n`,
  };
}

// The score transition is shared by the human and strategy versions.
// Only the choice of action and the series reporting differ.
function programs(auto) {
  const count = auto ? games : 1;
  return {
    javascript: javascript(auto, count),
    python: python(auto, count),
    go: go(auto, count),
    rust: rust(auto, count),
  };
}

function javascript(auto, count) {
  return `${
    auto
      ? `console.log("${strategies}");
let firstWins = 0;
let lowWins = 0;
`
      : ''
  }let game = 0;
let active = 1;
while (game < ${count} && active === 1) {
  const scores = [0, 0];
  let turn = game % 2;
  let pot = 0;
  while (active === 1 && scores[0] < 100 && scores[1] < 100) {
    const player = turn + 1;
    ${
      auto
        ? `let action = 1;
    if (pot >= 15 + turn * 5 || pot + scores[turn] >= 100) action = 2;`
        : `console.log(\`Player \${player} score \${scores[turn]} turn \${pot}\`);
    console.log("${prompt}");
    const command = readLine();
    let action = 0;
    if (command === "r") {
      action = 1;
    } else if (command === "h") {
      action = 2;
    } else if (command === "q" || command === "") {
      active = 0;
    } else {
      console.log("Invalid action");
    }`
    }
    if (action === 1) {
      const face = Math.floor(Math.random() * 6) + 1;
      if (game === 0) console.log(\`Player \${player} rolls \${face}\`);
      if (face === 1) {
        pot = 0;
        turn = 1 - turn;
      } else {
        pot += face;
      }
    } else if (action === 2) {
      scores[turn] += pot;
      if (game === 0) console.log(\`Player \${player} holds \${pot} score \${scores[turn]}\`);
      if (scores[turn] >= 100) {
        console.log(\`Player \${player} wins\`);${
          auto
            ? `
        if (turn === game % 2) firstWins++;
        if (turn === 0) lowWins++;`
            : ''
        }
      }
      pot = 0;
      turn = 1 - turn;
    }
  }
  game++;
}${
    auto
      ? `
const highWins = ${games} - lowWins;
console.log(\`First wins \${firstWins}. Hold 15 wins \${lowWins}. Hold 20 wins \${highWins}.\`);`
      : ''
  }`;
}

function python(auto, count) {
  return `${
    auto
      ? `print("${strategies}")
started = 0
short = 0
`
      : ''
  }game = 0
running = 1
while game < ${count} and running == 1:
    bank = [0, 0]
    side = game % 2
    points = 0
    while running == 1 and bank[0] < 100 and bank[1] < 100:
        player = side + 1
        ${
          auto
            ? `choice = 1
        if points + bank[side] >= 100 or points >= 15 + 5 * side:
            choice = 2`
            : `print(f"Player {player} score {bank[side]} turn {points}")
        print("${prompt}")
        line = read_line()
        choice = 0
        if line == "h":
            choice = 2
        elif line == "r":
            choice = 1
        elif line == "" or line == "q":
            running = 0
        else:
            print("Invalid action")`
        }
        if choice == 2:
            bank[side] += points
            if game == 0:
                print(f"Player {player} holds {points} score {bank[side]}")
            if bank[side] >= 100:
                print(f"Player {player} wins")${
                  auto
                    ? `
                if side == 0:
                    short += 1
                if side == game % 2:
                    started += 1`
                    : ''
                }
            points = 0
            side = 1 - side
        elif choice == 1:
            die = randrange(6) + 1
            if game == 0:
                print(f"Player {player} rolls {die}")
            if die > 1:
                points += die
            else:
                points = 0
                side = 1 - side
    game += 1${
      auto
        ? `
high = ${games} - short
print(f"First wins {started}. Hold 15 wins {short}. Hold 20 wins {high}.")`
        : ''
    }`;
}

function go(auto, count) {
  return `func main() {
    ${
      auto
        ? `fmt.Println("${strategies}")
    leads := 0
    early := 0
    `
        : ''
    }game := 0
    playing := 1
    for game < ${count} && playing == 1 {
        totals := []int{0, 0}
        side := game % 2
        pending := 0
        for playing == 1 && totals[0] < 100 && totals[1] < 100 {
            id := side + 1
            ${
              auto
                ? `action := 1
            limit := 15 + side * 5
            if pending >= limit || totals[side] + pending >= 100 {
                action = 2
            }`
                : `fmt.Println(fmt.Sprintf("Player %v score %v turn %v", id, totals[side], pending))
            fmt.Println("${prompt}")
            reply := utReadLine()
            action := 0
            if reply == "r" {
                action = 1
            } else if reply == "h" {
                action = 2
            } else if reply == "q" || reply == "" {
                playing = 0
            } else {
                fmt.Println("Invalid action")
            }`
            }
            if action == 1 {
                die := 1 + ut_random_below(6)
                if game == 0 {
                    fmt.Println(fmt.Sprintf("Player %v rolls %v", id, die))
                }
                if die == 1 {
                    pending = 0
                    side = 1 - side
                } else {
                    pending += die
                }
            } else if action == 2 {
                totals[side] += pending
                if game == 0 {
                    fmt.Println(fmt.Sprintf("Player %v holds %v score %v", id, pending, totals[side]))
                }
                if totals[side] >= 100 {
                    fmt.Println(fmt.Sprintf("Player %v wins", id))${
                      auto
                        ? `
                    if side == game % 2 {
                        leads++
                    }
                    if side == 0 {
                        early++
                    }`
                        : ''
                    }
                }
                side = 1 - side
                pending = 0
            }
        }
        game++
    }${
      auto
        ? `
    late := ${games} - early
    fmt.Println(fmt.Sprintf("First wins %v. Hold 15 wins %v. Hold 20 wins %v.", leads, early, late))`
        : ''
    }
}`;
}

function rust(auto, count) {
  return `fn main() {
    ${
      auto
        ? `println!("${strategies}");
    let mut starters = 0;
    let mut low = 0;
    `
        : ''
    }let mut game = 0;
    let ${auto ? '' : 'mut '}running = 1;
    while game < ${count} && running == 1 {
        let mut scores = vec![0, 0];
        let mut turn = game % 2;
        let mut gain = 0;
        while running == 1 && scores[0] < 100 && scores[1] < 100 {
            let player = turn + 1;
            ${
              auto
                ? `let mut action = 1;
            if scores[turn as usize] + gain >= 100 || gain >= 15 + 5 * turn {
                action = 2;
            }`
                : `println!("Player {} score {} turn {}", player, scores[turn as usize], gain);
            println!("${prompt}");
            let line = read_line();
            let mut action = 0;
            if line == "h" {
                action = 2;
            } else if line == "r" {
                action = 1;
            } else if line == "" || line == "q" {
                running = 0;
            } else {
                println!("Invalid action");
            }`
            }
            if action == 2 {
                scores[turn as usize] += gain;
                if game == 0 {
                    println!("Player {} holds {} score {}", player, gain, scores[turn as usize]);
                }
                if scores[turn as usize] >= 100 {
                    println!("Player {} wins", player);${
                      auto
                        ? `
                    if turn == 0 {
                        low += 1;
                    }
                    if turn == game % 2 {
                        starters += 1;
                    }`
                        : ''
                    }
                }
                turn = 1 - turn;
                gain = 0;
            } else if action == 1 {
                let roll = ut_random_below(6) + 1;
                if game == 0 {
                    println!("Player {} rolls {}", player, roll);
                }
                if roll > 1 {
                    gain += roll;
                } else {
                    gain = 0;
                    turn = 1 - turn;
                }
            }
        }
        game += 1;
    }${
      auto
        ? `
    let high = ${games} - low;
    println!("First wins {}. Hold 15 wins {}. Hold 20 wins {}.", starters, low, high);`
        : ''
    }
}`;
}

export const pig = {
  pageid: 8934,
  revision: 420511,
  ...programs(false),
  runs: [
    replay([
      4,
      6,
      'h',
      5,
      1,
      2,
      1,
      'bad',
      3,
      4,
      'h',
      ...Array(15).fill(6),
      'h',
    ]),
    replay([6, 'h', 2, 'h', 3, 1, ...Array(17).fill(6), 'h']),
    replay([5, 1, 6, 'q']),
    replay([5, 'h']),
  ],
};
export const pigPlayer = {
  pageid: 8935,
  revision: 417545,
  automated: true,
  ...programs(true),
  runs: [replay(undefined, 73), replay(undefined, 311)],
};
