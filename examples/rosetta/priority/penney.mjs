// Encode H as zero, T as one. For a first choice ABC use the
// counter-pattern (opposite of B)AB. Keep only the last three tosses.
const triples = ['HHH', 'HHT', 'HTH', 'HTT', 'THH', 'THT', 'TTH', 'TTT'];
const list = triples.map((s) => JSON.stringify(s)).join(', ');
const owned = triples.map((s) => `String::from("${s}")`).join(', ');
const prompt = 'Choose a different triple of H and T';
const again = 'Again? y to play';

export const penney = {
  pageid: 10323,
  revision: 420986,
  runs: [
    {
      input: 'HHT\ny\nTHT\nHHT\nn',
      randomDraws: { bound: 2, values: [0, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1] },
      stdout: [
        'You first',
        prompt,
        'You HHT',
        'Computer THH',
        'H',
        'T',
        'H',
        'H',
        'Score you 0 computer 1',
        again,
        'Computer THT',
        prompt,
        'Invalid choice',
        prompt,
        'You HHT',
        'H',
        'H',
        'T',
        'Score you 1 computer 1',
        again,
        '',
      ].join('\n'),
    },
    {
      input: 'ttt\nTTT\n',
      randomDraws: { bound: 2, values: [0, 1, 1, 1] },
      stdout: [
        'You first',
        prompt,
        'Invalid choice',
        prompt,
        'You TTT',
        'Computer HTT',
        'T',
        'T',
        'T',
        'Score you 1 computer 0',
        again,
        '',
      ].join('\n'),
    },
    {
      input: '',
      randomDraws: { bound: 2, values: [1, 0, 0, 0] },
      stdout: `Computer HHH\n${prompt}\n`,
    },
  ],
  javascript: `const patterns = [${list}];
let humanWins = 0;
let cpuWins = 0;
let playing = 1;
while (playing === 1) {
  let cpu = -1;
  if (Math.floor(Math.random() * 2) === 1) {
    cpu = 0;
    for (let i = 0; i < 3; i++) {
      cpu = cpu * 2 + Math.floor(Math.random() * 2);
    }
    console.log(\`Computer \${patterns[cpu]}\`);
  } else {
    console.log("You first");
  }
  let human = -1;
  while (human < 0 && playing === 1) {
    console.log("${prompt}");
    const line = readLine();
    if (line === "") {
      playing = 0;
    } else {
      for (let i = 0; i < 8; i++) {
        if (patterns[i] === line && i !== cpu) human = i;
      }
      if (human < 0) console.log("Invalid choice");
    }
  }
  if (playing === 1) {
    console.log(\`You \${patterns[human]}\`);
    if (cpu < 0) {
      const prefix = Math.trunc(human / 2);
      cpu = prefix + 4 * (1 - prefix % 2);
      console.log(\`Computer \${patterns[cpu]}\`);
    }
    let count = 0;
    let last = 0;
    while (count < 3 || (last !== human && last !== cpu)) {
      const toss = Math.floor(Math.random() * 2);
      if (toss === 0) {
        console.log("H");
      } else {
        console.log("T");
      }
      last = (last * 2 + toss) % 8;
      count++;
    }
    if (last === human) {
      humanWins++;
    } else {
      cpuWins++;
    }
    console.log(\`Score you \${humanWins} computer \${cpuWins}\`);
    console.log("${again}");
    const answer = readLine();
    if (answer !== "y") playing = 0;
  }
}`,
  python: `patterns = [${list}]
wins = 0
losses = 0
active = 1
while active == 1:
    rival = -1
    if randrange(2) == 0:
        print("You first")
    else:
        rival = 0
        for _i in range(3):
            rival = 2 * rival + randrange(2)
        print(f"Computer {patterns[rival]}")
    user = -1
    while active == 1 and user == -1:
        print("${prompt}")
        word = read_line()
        if word == "":
            active = 0
        else:
            for index in range(8):
                if index != rival and word == patterns[index]:
                    user = index
            if user < 0:
                print("Invalid choice")
    if active == 1:
        print(f"You {patterns[user]}")
        if rival == -1:
            rival = user // 2
            if rival % 2 == 0:
                rival += 4
            print(f"Computer {patterns[rival]}")
        tosses = 0
        window = 0
        while tosses < 3 or (window != user and window != rival):
            bit = randrange(2)
            if bit == 1:
                print("T")
            else:
                print("H")
            window = window % 4 * 2 + bit
            tosses += 1
        if window == rival:
            losses += 1
        else:
            wins += 1
        print(f"Score you {wins} computer {losses}")
        print("${again}")
        response = read_line()
        if response != "y":
            active = 0`,
  go: `func main() {
    choices := []string{${list}}
    gamesWon := 0
    gamesLost := 0
    playing := 1
    for playing == 1 {
        computer := -1
        if ut_random_below(2) == 1 {
            computer = 0
            for j := 0; j < 3; j++ {
                computer = computer * 2 + ut_random_below(2)
            }
            fmt.Println(fmt.Sprintf("Computer %v", choices[computer]))
        } else {
            fmt.Println("You first")
        }
        player := -1
        for player == -1 && playing == 1 {
            fmt.Println("${prompt}")
            pick := utReadLine()
            if pick == "" {
                playing = 0
            } else {
                for j := 0; j < 8; j++ {
                    if choices[j] == pick && j != computer {
                        player = j
                    }
                }
                if player < 0 {
                    fmt.Println("Invalid choice")
                }
            }
        }
        if playing == 1 {
            fmt.Println(fmt.Sprintf("You %v", choices[player]))
            if computer < 0 {
                pair := player / 2
                computer = (1 - pair % 2) * 4 + pair
                fmt.Println(fmt.Sprintf("Computer %v", choices[computer]))
            }
            seq := 0
            size := 0
            for size < 3 || (seq != computer && seq != player) {
                flip := ut_random_below(2)
                if flip == 0 {
                    fmt.Println("H")
                } else {
                    fmt.Println("T")
                }
                seq = (seq * 2 + flip) % 8
                size++
            }
            if seq == player {
                gamesWon++
            } else {
                gamesLost++
            }
            fmt.Println(fmt.Sprintf("Score you %v computer %v", gamesWon, gamesLost))
            fmt.Println("${again}")
            answer := utReadLine()
            if answer != "y" {
                playing = 0
            }
        }
    }
}`,
  rust: `fn main() {
    let labels = vec![${owned}];
    let mut won = 0;
    let mut lost = 0;
    let mut running = 1;
    while running == 1 {
        let mut machine = -1;
        if ut_random_below(2) == 0 {
            println!("You first");
        } else {
            machine = 0;
            for _i in 0..3 {
                machine = machine * 2 + ut_random_below(2);
            }
            println!("Computer {}", labels[machine as usize]);
        }
        let mut person = -1;
        while running == 1 && person < 0 {
            println!("${prompt}");
            let entry = read_line();
            if entry == "" {
                running = 0;
            } else {
                for i in 0..8 {
                    if i != machine && labels[i as usize] == entry {
                        person = i;
                    }
                }
                if person < 0 {
                    println!("Invalid choice");
                }
            }
        }
        if running == 1 {
            println!("You {}", labels[person as usize]);
            if machine < 0 {
                machine = person / 2;
                if machine % 2 == 0 {
                    machine += 4;
                }
                println!("Computer {}", labels[machine as usize]);
            }
            let mut bits = 0;
            let mut n = 0;
            while n < 3 || (bits != person && bits != machine) {
                let coin = ut_random_below(2);
                bits = (2 * bits + coin) % 8;
                if coin == 1 {
                    println!("T");
                } else {
                    println!("H");
                }
                n += 1;
            }
            if bits == person {
                won += 1;
            } else {
                lost += 1;
            }
            println!("Score you {} computer {}", won, lost);
            println!("${again}");
            let reply = read_line();
            if reply != "y" {
                running = 0;
            }
        }
    }
}`,
};
