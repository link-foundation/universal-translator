// A secret is selected by rank among the 9 * 8 * 7 * 6 permutations.
// Use strings and a freshly filtered list for the reference transcripts.
const secrets = [];
for (let n = 1234; n <= 9876; n++) {
  const text = String(n);
  if (!text.includes('0') && new Set(text).size === 4) {
    secrets.push(text);
  }
}

function feedback(secret, guess) {
  const digits = [...guess];
  const bulls = digits.filter((d, i) => secret[i] === d).length;
  return `${bulls} ${digits.filter((d) => secret.includes(d)).length - bulls}`;
}

function play(secret, input) {
  const messages = ['Guess?'];
  for (const guess of input.replace(/\r\n/gu, '\n').split('\n')) {
    if (!secrets.includes(guess)) {
      messages.push('Invalid');
    } else {
      messages.push(feedback(secret, guess));
      if (guess === secret) {
        break;
      }
    }
    messages.push('Guess?');
  }
  return {
    input,
    randomDraws: { bound: secrets.length, values: [secrets.indexOf(secret)] },
    stdout: `${messages.join('\n')}\n`,
  };
}

function solve(secret) {
  let choices = secrets;
  const guesses = [];
  const scores = [];
  while (choices.length) {
    const guess = choices[0];
    const value = feedback(secret, guess);
    guesses.push(guess);
    scores.push(value);
    if (guess === secret) {
      return { input: scores.join('\n'), stdout: `${guesses.join('\n')}\n` };
    }
    choices = choices.filter((n) => feedback(n, guess) === value);
  }
  throw new Error(`Lost secret ${secret}`);
}

// The four source programs compute with integers. Encode a pair of
// counts as 10 * bulls + cows. Inputs have no repeated digits.
const rules = {
  javascript: `function allowed(n) {
  let digits = n;
  for (let i = 0; i < 4; i++) {
    const d = digits % 10;
    if (d === 0) return 0;
    let rest = Math.trunc(digits / 10);
    digits = rest;
    while (rest > 0) {
      if (d === rest % 10) return 0;
      rest = Math.trunc(rest / 10);
    }
  }
  return 1;
}

function score(secret, guess) {
  let result = 0;
  let a = secret;
  for (let i = 0; i < 4; i++) {
    let b = guess;
    for (let j = 0; j < 4; j++) {
      if (a % 10 === b % 10) {
        result++;
        if (i === j) result += 9;
      }
      b = Math.trunc(b / 10);
    }
    a = Math.trunc(a / 10);
  }
  return result;
}`,
  python: `def allowed(n):
    digits = n
    while digits > 0:
        last = digits % 10
        if last == 0:
            return 0
        digits = digits // 10
        rest = digits
        while rest > 0:
            if rest % 10 == last:
                return 0
            rest = rest // 10
    return 1

def score(secret, guess):
    bulls = 0
    cows = 0
    left = secret
    for i in range(4):
        right = guess
        for j in range(4):
            if left % 10 == right % 10:
                if i == j:
                    bulls += 1
                else:
                    cows += 1
            right = right // 10
        left = left // 10
    return bulls * 10 + cows`,
  go: `func allowed(n int) int {
    a := n / 1000
    b := n / 100 % 10
    c := n / 10 % 10
    d := n % 10
    if b == 0 || c == 0 || d == 0 || a == b || a == c || a == d || b == c || b == d || c == d {
        return 0
    }
    return 1
}

func score(secret int, guess int) int {
    value := 0
    a := secret
    for i := 0; i < 4; i++ {
        b := guess
        for j := 0; j < 4; j++ {
            if a % 10 == b % 10 {
                if i == j {
                    value += 10
                } else {
                    value++
                }
            }
            b = b / 10
        }
        a = a / 10
    }
    return value
}`,
  rust: `fn allowed(n: i64) -> i64 {
    let mut left = n;
    while left > 0 {
        let digit = left % 10;
        if digit == 0 {
            return 0;
        }
        left = left / 10;
        let mut other = left;
        while other > 0 {
            if digit == other % 10 {
                return 0;
            }
            other = other / 10;
        }
    }
    return 1;
}

fn score(secret: i64, guess: i64) -> i64 {
    let mut points = 0;
    let mut a = secret;
    let mut place = 1;
    while a > 0 {
        let mut b = guess;
        let mut pos = 1;
        while b > 0 {
            if b % 10 == a % 10 {
                points += 1;
                if place == pos {
                    points += 9;
                }
            }
            b = b / 10;
            pos += 1;
        }
        a = a / 10;
        place += 1;
    }
    return points;
}`,
};

export const bulls = {
  pageid: 2023,
  revision: 420390,
  runs: [
    play('1234', '5678\n4321\n1234\n9876'),
    play('9876', '123\n0000\n0987\r\n12345\n1233\n🦊\n\n9786\r\n9876'),
    play('3871', '1345\n3187\n3871'),
    {
      input: '',
      randomDraws: { bound: 3024, values: [123] },
      stdout: 'Guess?\n',
    },
  ],
  javascript: `${rules.javascript}

let skip = Math.floor(Math.random() * 3024);
let secret = 1233;
while (skip >= 0) {
  secret++;
  skip -= allowed(secret);
}
let playing = 1;
while (playing === 1) {
  console.log("Guess?");
  const guess = readGuess();
  if (guess < 0) {
    playing = 0;
  } else if (guess === 0 || allowed(guess) === 0) {
    console.log("Invalid");
  } else {
    const points = score(secret, guess);
    const bulls = Math.trunc(points / 10);
    const cows = points % 10;
    console.log(\`\${bulls} \${cows}\`);
    if (bulls === 4) playing = 0;
  }
}`,
  python: `${rules.python}

rank = randrange(3024) + 1
secret = 1233
while rank > 0:
    secret += 1
    if allowed(secret) == 1:
        rank -= 1
print("Guess?")
guess = read_guess()
while guess >= 0 and guess != secret:
    if guess == 0 or allowed(guess) == 0:
        print("Invalid")
    else:
        points = score(secret, guess)
        right = points // 10
        misplaced = points % 10
        print(f"{right} {misplaced}")
    print("Guess?")
    guess = read_guess()
if guess == secret:
    print("4 0")`,
  go: `${rules.go}

func main() {
    rank := ut_random_below(3024)
    secret := 1233
    for rank >= 0 {
        secret++
        rank -= allowed(secret)
    }
    guess := 0
    for guess >= 0 && guess != secret {
        fmt.Println("Guess?")
        guess = readGuess()
        if guess == 0 || guess > 0 && allowed(guess) == 0 {
            fmt.Println("Invalid")
        } else if guess > 0 {
            points := score(secret, guess)
            fmt.Println(fmt.Sprintf("%v %v", points / 10, points % 10))
        }
    }
}`,
  rust: `${rules.rust}

fn main() {
    let mut remaining = ut_random_below(3024) + 1;
    let mut target = 1233;
    while remaining > 0 {
        target += 1;
        remaining -= allowed(target);
    }
    let mut playing = 1;
    while playing == 1 {
        println!("Guess?");
        let number = read_guess();
        if number == -1 {
            playing = 0;
        } else if number == 0 || allowed(number) == 0 {
            println!("Invalid");
        } else {
            let points = score(target, number);
            println!("{} {}", points / 10, points % 10);
            if points == 40 {
                playing = 0;
            }
        }
    }
}`,
};

export const bullsPlayer = {
  pageid: 5090,
  revision: 415682,
  runs: [
    solve('1234'),
    solve('9876'),
    solve('3871'),
    solve('8234'),
    { input: '0 0\n0 0\n', stdout: '1234\n5678\nInconsistent\n' },
    { input: '?\n3 1\n', stdout: '1234\n1234\nInconsistent\n' },
    { input: '', stdout: '1234\n' },
  ],
  javascript: `${rules.javascript}

const keep = new Array(9877).fill(0);
for (let n = 1234; n < 9877; n++) {
  keep[n] = allowed(n);
}
let guess = 1234;
let active = 1;
while (active === 1) {
  console.log(guess);
  const line = readLine();
  let points = -1;
  for (let b = 0; b < 5; b++) {
    for (let c = 0; c <= 4 - b; c++) {
      if (line === \`\${b} \${c}\`) points = 10 * b + c;
    }
  }
  if (line === "" || points === 40) {
    active = 0;
  } else if (points >= 0) {
    let next = 0;
    for (let n = guess + 1; n < 9877; n++) {
      if (keep[n] === 1) {
        if (score(guess, n) !== points) {
          keep[n] = 0;
        } else if (next === 0) {
          next = n;
        }
      }
    }
    guess = next;
    if (guess === 0) {
      console.log("Inconsistent");
      active = 0;
    }
  }
}`,
  python: `${rules.python}

choices = [0] * 3024
count = 0
for n in range(1234, 9877):
    if allowed(n) == 1:
        choices[count] = n
        count += 1
while count > 0:
    guess = choices[0]
    print(guess)
    reply = read_line()
    result = -1
    for bulls in range(5):
        for cows in range(5 - bulls):
            if reply == f"{bulls} {cows}":
                result = 10 * bulls + cows
    if reply == "" or result == 40:
        count = 0
    elif result >= 0:
        kept = 0
        for i in range(1, count):
            candidate = choices[i]
            if score(candidate, guess) == result:
                choices[kept] = candidate
                kept += 1
        count = kept
        if count == 0:
            print("Inconsistent")`,
  go: `${rules.go}

func main() {
    available := make([]int, 9877)
    for n := 1234; n < 9877; n++ {
        available[n] = allowed(n)
    }
    guess := 1234
    for guess > 0 {
        fmt.Println(guess)
        line := utReadLine()
        reply := -1
        for b := 0; b <= 4; b++ {
            for c := 0; c < 5 - b; c++ {
                if line == fmt.Sprintf("%v %v", b, c) {
                    reply = b * 10 + c
                }
            }
        }
        if line == "" || reply == 40 {
            guess = 0
        } else if reply >= 0 {
            next := 0
            for n := 9876; n > guess; n-- {
                if available[n] == 1 {
                    if score(n, guess) == reply {
                        next = n
                    } else {
                        available[n] = 0
                    }
                }
            }
            guess = next
            if guess == 0 {
                fmt.Println("Inconsistent")
            }
        }
    }
}`,
  rust: `${rules.rust}

fn main() {
    let mut pool = vec![0; 3024];
    let mut size = 0;
    for n in 1234..9877 {
        if allowed(n) == 1 {
            pool[size as usize] = n;
            size += 1;
        }
    }
    while size > 0 {
        let trial = pool[0];
        println!("{}", trial);
        let text = read_line();
        let mut points = -1;
        for exact in 0..5 {
            for other in 0..5 - exact {
                if text == format!("{} {}", exact, other) {
                    points = exact * 10 + other;
                }
            }
        }
        if text == "" || points == 40 {
            size = 0;
        } else if points >= 0 {
            let mut left = 0;
            for k in 1..size {
                let item = pool[k as usize];
                if score(trial, item) == points {
                    pool[left as usize] = item;
                    left += 1;
                }
            }
            size = left;
            if size == 0 {
                println!("Inconsistent");
            }
        }
    }
}`,
};
