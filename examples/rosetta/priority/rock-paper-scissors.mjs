// In each cycle the next weapon beats the previous one. With five
// weapons each also beats the weapon two places behind it.
const classic = ['rock', 'paper', 'scissors'];
const extra = ['rock', 'Spock', 'paper', 'lizard', 'scissors'];
const weapons = [...classic, ...extra];
const literals = weapons.map((s) => JSON.stringify(s));
const list = literals.join(', ');
const owned = literals.map((s) => `String::from(${s})`).join(', ');
const defeats = {
  rock: ['scissors', 'lizard'],
  paper: ['rock', 'Spock'],
  scissors: ['paper', 'lizard'],
  lizard: ['Spock', 'paper'],
  Spock: ['scissors', 'rock'],
};
const mode = 'Classic or extended?';
const play = 'Choose a weapon or quit';

// Build the transcript with a bag of tickets, one initial ticket per
// weapon. Include an out-of-range ticket to check rejection sampling.
function replay(choices, turns, ranks, reject = false) {
  const values = [];
  const output = [mode];
  const bag = [...choices];
  const commands = [choices === classic ? 'classic' : 'extended'];
  for (const [i, rank] of ranks.entries()) {
    const width = Math.ceil(Math.log2(bag.length));
    if (reject && 2 ** width > bag.length) {
      values.push(...Array(width).fill(1));
    }
    const ticket = rank % bag.length;
    values.push(...[...ticket.toString(2).padStart(width, '0')].map(Number));
    const prediction = bag.toSorted(
      (a, b) => choices.indexOf(a) - choices.indexOf(b)
    )[ticket];
    const computer =
      choices[(choices.indexOf(prediction) + 1) % choices.length];
    output.push(play);
    const user = turns[i];
    if (!user) {
      break;
    }
    commands.push(user);
    if (user === 'quit') {
      break;
    }
    if (!choices.includes(user)) {
      output.push('Invalid');
      continue;
    }
    const result =
      user === computer
        ? 'Draw'
        : defeats[user].includes(computer)
          ? 'You win'
          : 'Computer wins';
    output.push(`Computer ${computer}`, result);
    bag.push(user);
  }
  return {
    input: commands.join('\n'),
    randomDraws: { bound: 2, values },
    stdout: `${output.join('\n')}\n`,
  };
}

export const rockPaperScissors = {
  pageid: 7373,
  revision: 416018,
  runs: [
    replay(
      classic,
      ['rock', 'rock', 'lizard', 'paper', 'scissors', 'rock', 'quit'],
      [2, 1, 3, 4, 0, 3, 6],
      true
    ),
    replay(
      extra,
      ['Spock', 'rock', 'lizard', 'paper', 'scissors', 'Spock', 'rock'],
      [0, 5, 4, 3, 8, 7, 5, 10],
      true
    ),
    ...[classic, extra].flatMap((items) =>
      items.map((_, rank) =>
        replay(
          items,
          items,
          items.map((__, round) => rank + Math.min(round, rank)).concat(0)
        )
      )
    ),
  ],
  javascript: `const weapons = [${list}];
console.log("${mode}");
const variant = readLine();
let count = 3;
let base = 0;
if (variant === "extended") {
  count = 5;
  base = 3;
}
const frequencies = [1,1,1,1,1];
let total = count;
let playing = 1;
while (playing === 1) {
  let ticket = total;
  while (ticket >= total) {
    ticket = 0;
    let span = 1;
    while (span < total) {
      ticket = ticket * 2 + Math.floor(Math.random() * 2);
      span *= 2;
    }
  }
  let guess = 0;
  while (ticket >= frequencies[guess]) {
    ticket -= frequencies[guess];
    guess++;
  }
  const cpu = (guess + 1) % count;
  console.log("${play}");
  const line = readLine();
  if (line === "" || line === "quit") {
    playing = 0;
  } else {
    let move = 0;
    while (move < count && weapons[base + move] !== line) move++;
    if (move === count) {
      console.log("Invalid");
    } else {
      console.log(\`Computer \${weapons[base + cpu]}\`);
      const delta = (move + count - cpu) % count;
      if (delta === 0) console.log("Draw");
      else if (delta * 2 < count) console.log("You win");
      else console.log("Computer wins");
      frequencies[move]++;
      total++;
    }
  }
}`,
  python: `symbols = [${list}]
print("${mode}")
size = 3
offset = 0
if read_line() == "extended":
    size = 5
    offset = 3
weights = [1,1,1,1,1]
active = 1
while active == 1:
    tickets = 0
    for i in range(size):
        tickets += weights[i]
    capacity = 1
    while capacity < tickets:
        capacity *= 2
    slot = tickets
    while slot >= tickets:
        slot = 0
        place = capacity
        while place > 1:
            place = place // 2
            slot += randrange(2) * place
    counter = 0
    end = 0
    for j in range(size):
        if end <= slot:
            counter = (j + 1) % size
        end += weights[j]
    print("${play}")
    word = read_line()
    chosen = -1
    for k in range(size):
        if word == symbols[offset+k]:
            chosen = k
    if word == "" or word == "quit":
        active = 0
    elif chosen < 0:
        print("Invalid")
    else:
        weights[chosen] += 1
        print(f"Computer {symbols[offset+counter]}")
        if chosen == counter:
            print("Draw")
        elif counter == (chosen+1) % size or (size == 5 and counter == (chosen+2) % size):
            print("Computer wins")
        else:
            print("You win")`,
  go: `func main() {
    options := []string{${list}}
    fmt.Println("${mode}")
    width := 3
    first := 0
    if utReadLine() == "extended" {
        first = 3
        width = 5
    }
    cuts := []int{1,2,3,4,5}
    done := 0
    for done == 0 {
        limit := cuts[width-1]
        draw := limit
        for draw >= limit {
            draw = 0
            for scale := 1; scale < limit; scale *= 2 {
                draw = draw * 2 + ut_random_below(2)
            }
        }
        predicted := 0
        for cuts[predicted] <= draw {
            predicted++
        }
        computer := (predicted + 1) % width
        fmt.Println("${play}")
        input := utReadLine()
        if input == "" || input == "quit" {
            done = 1
        } else {
            choice := width
            for i := 0; i < width; i++ {
                if options[first+i] == input {
                    choice = i
                }
            }
            if choice == width {
                fmt.Println("Invalid")
            } else {
                for j := choice; j < width; j++ {
                    cuts[j]++
                }
                fmt.Println(fmt.Sprintf("Computer %v",options[first+computer]))
                if computer == choice {
                    fmt.Println("Draw")
                } else if (computer+width-choice)%width <= width/2 {
                    fmt.Println("Computer wins")
                } else {
                    fmt.Println("You win")
                }
            }
        }
    }
}`,
  rust: `fn main() {
    let labels = vec![${owned}];
    println!("${mode}");
    let mut origin = 0;
    let mut n = 3;
    if read_line() == "extended" {
        n = 5;
        origin = 3;
    }
    let mut freq = vec![1,1,1,1,1];
    let mut rounds = 0;
    let mut running = 1;
    while running == 1 {
        let bound = rounds + n;
        let mut pick = bound;
        while pick >= bound {
            pick = 0;
            let mut range = 1;
            while range < bound {
                pick *= 2;
                pick += ut_random_below(2);
                range *= 2;
            }
        }
        let mut remaining = bound;
        let mut expected = n - 1;
        while pick < remaining - freq[expected as usize] {
            remaining -= freq[expected as usize];
            expected -= 1;
        }
        let reply = (expected + 1) % n;
        println!("${play}");
        let line = read_line();
        if line == "quit" || line == "" {
            running = 0;
        } else {
            let mut player = 0;
            while player < n && labels[(origin+player) as usize] != line {
                player += 1;
            }
            if player == n {
                println!("Invalid");
            } else {
                println!("Computer {}", labels[(origin+reply) as usize]);
                if reply == player {
                    println!("Draw");
                } else if (reply+1)%n == player || (n == 5 && (reply+2)%n == player) {
                    println!("You win");
                } else {
                    println!("Computer wins");
                }
                rounds += 1;
                freq[player as usize] += 1;
            }
        }
    }
}`,
};
