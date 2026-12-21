// Play from the same unsorted position each time. The transcript oracle
// uses slices. The four programs swap a prefix in place.
import assert from 'node:assert/strict';

function transcript(moves, separator = '\n') {
  let board = '213678954';
  let stdout = `${board}\n`;
  for (const n of moves) {
    assert.notEqual(board, '123456789');
    board = Array.from(board.slice(0, n)).reverse().join('') + board.slice(n);
    stdout += `Reverse how many?\n${board}\n`;
  }
  assert.equal(board, '123456789');
  return {
    input: moves.join(separator),
    stdout: `${stdout}Score: ${moves.length}\n`,
  };
}

export const reversalGame = {
  pageid: 4426,
  revision: 420145,
  runs: [
    transcript([4, 7, 9, 3, 6, 2]),
    transcript([1, 8, 8, 4, 7, 9, 3, 6, 2], '\r\n'),
    { input: '', stdout: '213678954\nReverse how many?\n' },
  ],
  javascript: `const board = [2, 1, 3, 6, 7, 8, 9, 5, 4];
let turns = 0;
let playing = 1;
while (playing === 1) {
  let text = "";
  for (let i = 0; i < 9; i++) {
    text = \`\${text}\${board[i]}\`;
  }
  console.log(text);
  if (text === "123456789") {
    console.log(\`Score: \${turns}\`);
    playing = 0;
  } else {
    console.log("Reverse how many?");
    const n = readGuess();
    if (n < 0) playing = 0;
    if (n > 0 && n <= 9) {
      for (let left = 0; left < Math.trunc(n / 2); left++) {
        const right = n - left - 1;
        const old = board[left];
        board[left] = board[right];
        board[right] = old;
      }
      turns++;
    }
  }
}`,
  python: `digits = [2, 1, 3, 6, 7, 8, 9, 5, 4]
score = 0
active = 1
while active == 1:
    row = ""
    sorted_all = 1
    for j in range(9):
        row = f"{row}{digits[j]}"
        if digits[j] != j + 1:
            sorted_all = 0
    print(row)
    if sorted_all == 1:
        print(f"Score: {score}")
        active = 0
    else:
        print("Reverse how many?")
        size = read_guess()
        if size == -1:
            active = 0
        elif size >= 1 and size <= 9:
            i = 0
            k = size - 1
            while i < k:
                saved = digits[k]
                digits[k] = digits[i]
                digits[i] = saved
                i += 1
                k -= 1
            score += 1`,
  go: `func main() {
    list := []int{2, 1, 3, 6, 7, 8, 9, 5, 4}
    count := 0
    state := 1
    for state == 1 {
        display := ""
        for i := 0; i < 9; i++ {
            display = fmt.Sprintf("%v%v", display, list[i])
        }
        fmt.Println(display)
        if display == "123456789" {
            fmt.Println(fmt.Sprintf("Score: %v", count))
            state = 0
        } else {
            fmt.Println("Reverse how many?")
            n := readGuess()
            if n < 0 {
                state = 0
            } else if n > 0 && n < 10 {
                for j := 0; j < n / 2; j++ {
                    peer := n - 1 - j
                    swap := list[j]
                    list[j] = list[peer]
                    list[peer] = swap
                }
                count++
            }
        }
    }
}`,
  rust: `fn main() {
    let mut deck = vec![2, 1, 3, 6, 7, 8, 9, 5, 4];
    let mut moves = 0;
    let mut running = 1;
    while running == 1 {
        let mut line = String::new();
        let mut matches = 0;
        for i in 0..9 {
            line = format!("{}{}", line, deck[i as usize]);
            if deck[i as usize] == i + 1 {
                matches += 1;
            }
        }
        println!("{}", line);
        if matches == 9 {
            println!("Score: {}", moves);
            running = 0;
        } else {
            println!("Reverse how many?");
            let width = read_guess();
            if width < 0 {
                running = 0;
            } else if width >= 1 && width < 10 {
                let mut a = 0;
                let mut b = width - 1;
                while b > a {
                    let last = deck[b as usize];
                    deck[b as usize] = deck[a as usize];
                    deck[a as usize] = last;
                    a += 1;
                    b -= 1;
                }
                moves += 1;
            }
        }
    }
}`,
};
