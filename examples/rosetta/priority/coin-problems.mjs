import { withText } from './strings.mjs';

// The schoolbook domain has two denominations. Output the pair in order
// of first mention. Each example supplies the facts to an independent
// enumeration oracle, while the programs receive only the English question.
const examples = [
  [
    'If a person has three times as many quarters as dimes and the total amount of money is $5.95, find the number of quarters and dimes.',
    25,
    10,
    595,
    (x, y) => x === 3 * y,
  ],
  [
    'I have 20 coins in dimes and nickels, worth $1.45.',
    10,
    5,
    145,
    (x, y) => x + y === 20,
  ],
  [
    'A jar contains 3 more nickels than pennies worth 51 cents.',
    5,
    1,
    51,
    (x, y) => x === y + 3,
  ],
  [
    'There are two fewer quarters than dimes. The total is $1.60.',
    25,
    10,
    160,
    (x, y) => x + 2 === y,
  ],
  [
    'Twice as many pennies as nickels make $0.35.',
    1,
    5,
    35,
    (x, y) => x === 2 * y,
  ],
  [
    'How many dimes and quarters make $1.70 if I have 3 times as many quarters as dimes?',
    10,
    25,
    170,
    (x, y) => y === 3 * x,
  ],
  [
    'Eleven coins worth $1.10 are quarters and dimes.',
    25,
    10,
    110,
    (x, y) => x + y === 11,
  ],
  [
    'How many nickels and dimes are there in 10 coins worth 52 cents?',
    5,
    10,
    52,
    (x, y) => x + y === 10,
  ],
  [
    'Can dimes and quarters make 25 cents in four coins?',
    10,
    25,
    25,
    (x, y) => x + y === 4,
  ],
  [
    'I have 8 coins worth $1.70, three times as many quarters as dimes.',
    25,
    10,
    170,
    (x, y) => x === 3 * y && x + y === 8,
  ],
  [
    'I have 6 coins worth $1.35, twice as many quarters as nickels.',
    25,
    5,
    135,
    (x, y) => x === 2 * y && x + y === 6,
  ],
  [
    'A purse holds 14 COINS, in quarters and dimes, worth $2.3.',
    25,
    10,
    230,
    (x, y) => x + y === 14,
  ],
  [
    'A nickel and penny collection contains 20 coins worth $1.',
    5,
    1,
    100,
    (x, y) => x + y === 20,
  ],
  ['I have quarters and pennies worth one dollar.', 25, 1, 100, () => true],
  [
    'I have 30 coins in pennies and nickels, worth 1 dollar and 10 cents.',
    1,
    5,
    110,
    (x, y) => x + y === 30,
  ],
];
function reference([, a, b, total, relation]) {
  const matches = [];
  for (let x = 0; x * a <= total; x++) {
    for (let y = 0; y * b <= total; y++) {
      if (a * x + b * y === total && relation(x, y)) {
        matches.push(`${x} ${y}`);
      }
    }
  }
  return matches.length === 1 ? matches[0] : 'no unique solution';
}

// A common vocabulary, separate scanners and equation solvers. Codes
// 0..11 denote quantities, -1..-25 coin values, -30..-36 grammar words.
const words =
  'zero one two three four five six seven eight nine ten eleven penny pennies nickel nickels dime dimes quarter quarters coin coins dollar dollars cent cents times twice more fewer less'.split(
    ' '
  );
const codes = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, -1, -1, -5, -5, -10, -10, -25, -25, -30,
  -30, -31, -31, -32, -32, -33, -34, -35, -36, -36,
];
const dictionary = words.map((w) => JSON.stringify(w)).join(', ');
const values = codes.join(', ');
const letters = 'abcdefghijklmnopqrstuvwxyz';
const alphabet = `${letters.toUpperCase() + letters}0123456789`;

export const coinProblems = withText({
  pageid: 9573,
  revision: 420942,
  name: 'coins',
  inputs: examples.map(([problem]) => [problem]),
  expected: examples.map(reference),
  javascript: `function coins(problem) {
    const words = [${dictionary}];
    const tags = [${values}];
    const tokens = [];
    let word = "";
    let amount = 0;
    let digits = 0;
    let money = false;
    let places = -1;
    const size = ut_scalar_length(problem);
    for (let i=0; i<=size; i++) {
        const ch = ut_scalar_at(problem, i);
        let pos = -1;
        for (let j=0; j<62; j++) {
            if (ut_scalar_compare(ch, ut_scalar_at("${alphabet}", j)) === 0) { pos = j; }
        }
        if (pos >= 52) {
            amount = amount*10 + pos-52;
            digits++;
            if (places >= 0) { places++; }
        } else if (pos >= 0) {
            word += ut_scalar_at("${letters}", pos % 26);
        } else if (ut_scalar_compare(ch, "$") === 0) {
            money = true;
        } else if (money && places < 0 && ut_scalar_compare(ch, ".") === 0) {
            places = 0;
        } else {
            if (digits > 0) {
                if (money) {
                    if (places > 2) { return "no unique solution"; }
                    if (places <= 0) { amount *= 100; }
                    if (places === 1) { amount *= 10; }
                }
                tokens.push(amount);
                if (money) { tokens.push(-32); }
            }
            if (ut_scalar_length(word) > 0) {
                for (let j=0; j<words.length; j++) {
                    if (ut_scalar_compare(word, words[j]) === 0) { tokens.push(tags[j]); }
                }
            }
            digits = 0;
            amount = 0;
            money = false;
            places = -1;
            word = "";
        }
    }
    let a = 0;
    let b = 0;
    let total = 0;
    let count = -1;
    let quantity = 0;
    let factor = 0;
    let difference = 0;
    let subject = 0;
    let pending = false;
    for (const tag of tokens) {
        if (tag >= 0) {
            quantity = tag;
        } else if (tag >= -25) {
            if (a === 0) { a = -tag; }
            if (a !== -tag && b === 0) { b = -tag; }
            if (a !== -tag && b !== -tag) { return "no unique solution"; }
            if (pending) { subject = -tag; }
            pending = false;
        } else if (tag === -30) {
            count = quantity;
        } else if (tag === -31) {
            total += quantity*100;
        } else if (tag === -32) {
            total += quantity;
        } else {
            pending = true;
            factor = 1;
            if (tag === -33) { factor = quantity; }
            if (tag === -34) { factor = 2; }
            if (tag === -35) { difference = quantity; }
            if (tag === -36) { difference = -quantity; }
        }
    }
    if (b === 0 || (count < 0 && subject === 0)) { return "no unique solution"; }
    let x = 0;
    let y = 0;
    if (count >= 0) {
        x = Math.trunc((total-b*count)/(a-b));
        y = count-x;
    } else if (subject === a) {
        y = Math.trunc((total-a*difference)/(a*factor+b));
        x = factor*y+difference;
    } else {
        x = Math.trunc((total-b*difference)/(a+b*factor));
        y = factor*x+difference;
    }
    if (x < 0 || y < 0 || a*x+b*y !== total) { return "no unique solution"; }
    if (subject === a && x !== factor*y+difference) { return "no unique solution"; }
    if (subject === b && y !== factor*x+difference) { return "no unique solution"; }
    return \`\${x} \${y}\`;
}`,
  python: `def coins(problem):
    vocabulary = [${dictionary}]
    codes = [${values}]
    stream = []
    end = ut_scalar_length(problem)
    cursor = 0
    while cursor < end:
        c = ut_scalar_at(problem, cursor)
        cash = c == "$"
        if cash:
            cursor += 1
        start = cursor
        word = ""
        number = 0
        decimals = -1
        scanning = True
        while cursor < end and scanning:
            c = ut_scalar_at(problem, cursor)
            index = 0
            while index < 62 and c != ut_scalar_at("${alphabet}", index):
                index += 1
            if index < 52:
                word += ut_scalar_at("${letters}", index % 26)
            elif index < 62:
                number = 10 * number + (index - 52)
                if decimals >= 0:
                    decimals += 1
            elif c == "." and cash and decimals < 0:
                decimals = 0
            else:
                scanning = False
            if scanning:
                cursor += 1
        if word != "":
            for k in range(len(vocabulary)):
                if vocabulary[k] == word:
                    stream.append(codes[k])
        elif cursor > start:
            if cash:
                if decimals > 2:
                    return "no unique solution"
                if decimals < 0:
                    decimals = 0
                while decimals < 2:
                    number *= 10
                    decimals += 1
            stream.append(number)
            if cash:
                stream.append(-32)
        else:
            cursor += 1
    first = 0
    second = 0
    value = 0
    amount = 0
    size = -1
    rule = 0
    multiple = 1
    extra = 0
    target = 0
    for code in stream:
        if code >= 0:
            amount = code
        elif code == -30:
            size = amount
        elif code == -31:
            value += 100 * amount
        elif code == -32:
            value += amount
        elif code < -32:
            rule = code
            if rule == -33:
                multiple = amount
            elif rule == -34:
                multiple = 2
            elif rule == -35:
                extra = amount
            else:
                extra = -amount
        else:
            if first == 0:
                first = -code
            elif -code != first:
                if second != 0 and second != -code:
                    return "no unique solution"
                second = -code
            if rule != 0:
                target = -code
                rule = 0
    result = "no unique solution"
    matches = 0
    if second > 0 and (size >= 0 or target != 0):
        x = 0
        while x * first <= value:
            rest = value - x * first
            if rest % second == 0:
                y = rest // second
                valid = size < 0 or x + y == size
                if target == first:
                    valid = valid and x == multiple * y + extra
                if target == second:
                    valid = valid and y == multiple * x + extra
                if valid:
                    matches += 1
                    result = f"{x} {y}"
            x += 1
    if matches != 1:
        return "no unique solution"
    return result`,
  go: `func coins(problem string) string {
    words := []string{${dictionary}}
    types := []int{${values}}
    a := 0
    b := 0
    count := -1
    total := 0
    multiplier := 1
    offset := 0
    waiting := false
    related := 0
    amount := 0
    word := ""
    number := -1
    currency := false
    precision := -1
    n := ut_scalar_length(problem)
    for i := 0; i < n+1; i++ {
        c := ut_scalar_at(problem, i)
        letter := ""
        digit := -1
        for j := 0; j < 26; j++ {
            if c == ut_scalar_at("${letters}", j) || c == ut_scalar_at("${letters.toUpperCase()}", j) {
                letter = ut_scalar_at("${letters}", j)
            }
        }
        for k := 0; k < 10; k++ {
            if c == ut_scalar_at("0123456789", k) {
                digit = k
            }
        }
        if letter != "" {
            word += letter
        } else if digit >= 0 {
            if number < 0 {
                number = 0
            }
            number = number*10 + digit
            if precision >= 0 {
                precision++
            }
        } else if c == "$" {
            currency = true
        } else if c == "." && currency && precision < 0 {
            precision = 0
        } else {
            if number >= 0 {
                if currency {
                    if precision > 2 {
                        return "no unique solution"
                    }
                    if precision <= 0 {
                        number *= 100
                    }
                    if precision == 1 {
                        number *= 10
                    }
                    total += number
                } else {
                    amount = number
                }
            }
            for w := 0; w < len(words); w++ {
                if words[w] == word {
                    code := types[w]
                    if code >= 0 {
                        amount = code
                    } else if code == -30 {
                        count = amount
                    } else if code == -31 {
                        total += 100*amount
                    } else if code == -32 {
                        total += amount
                    } else if code <= -33 {
                        waiting = true
                        if code == -33 {
                            multiplier = amount
                        } else if code == -34 {
                            multiplier = 2
                        } else if code == -35 {
                            offset = amount
                        } else {
                            offset = -amount
                        }
                    } else {
                        if a == 0 {
                            a = -code
                        }
                        if a != -code && b == 0 {
                            b = -code
                        }
                        if a != -code && b != -code {
                            return "no unique solution"
                        }
                        if waiting {
                            related = -code
                            waiting = false
                        }
                    }
                }
            }
            word = ""
            currency = false
            precision = -1
            number = -1
        }
    }
    if b == 0 || (count < 0 && related == 0) {
        return "no unique solution"
    }
    // Intersect the value equation with the count or comparison equation.
    left := 1
    right := 1
    constant := count
    if related == a {
        right = -multiplier
        constant = offset
    }
    if related == b {
        left = -multiplier
        constant = offset
    }
    determinant := a*right - b*left
    if determinant == 0 {
        return "no unique solution"
    }
    x := (total*right - b*constant) / determinant
    y := (a*constant - total*left) / determinant
    if x < 0 || y < 0 || x*a+y*b != total || x*left+y*right != constant {
        return "no unique solution"
    }
    if count >= 0 && x+y != count {
        return "no unique solution"
    }
    return fmt.Sprintf("%v %v", x, y)
}`,
  rust: `fn coins(problem: &str) -> String {
    let labels = vec![${words.map((w) => `String::from(${JSON.stringify(w)})`).join(', ')}];
    let tags = vec![${values}];
    let mut facts: Vec<i64> = Vec::new();
    let mut i = 0;
    let limit = ut_scalar_length(problem);
    while i < limit {
        let cash = ut_scalar_at(problem, i) == "$";
        if cash {
            i += 1;
        }
        let mut text = String::new();
        let mut value = 0;
        let mut scale = -1;
        let mut digits = 0;
        let mut active = true;
        while i < limit && active {
            let letter = ut_scalar_at(problem, i);
            let mut k = 0;
            while k < 62 && letter != ut_scalar_at("${alphabet}", k) {
                k += 1;
            }
            if k < 52 {
                text.push_str(&ut_scalar_at("${letters}", k % 26));
            } else if k < 62 {
                digits += 1;
                value = value * 10 + k - 52;
                if scale >= 0 {
                    scale += 1;
                }
            } else if cash && letter == "." && scale < 0 {
                scale = 0;
            } else {
                active = false;
            }
            i += 1;
        }
        if digits > 0 {
            if cash {
                if scale > 2 {
                    return String::from("no unique solution");
                }
                if scale < 1 {
                    value *= 100;
                }
                if scale == 1 {
                    value *= 10;
                }
            }
            facts.push(value);
            if cash {
                facts.push(-32);
            }
        }
        if text != "" {
            for j in 0..labels.len() as i64 {
                if text == labels[j as usize] {
                    facts.push(tags[j as usize]);
                }
            }
        }
    }
    let mut first = 0;
    let mut last = 0;
    let mut sum = 0;
    let mut count = -1;
    let mut previous = 0;
    let mut subject = 0;
    let mut ratio = 1;
    let mut delta = 0;
    let mut pending = false;
    for index in 0..facts.len() as i64 {
        let t = facts[index as usize];
        if t >= 0 {
            previous = t;
        } else if t == -31 {
            sum += previous * 100;
        } else if t == -32 {
            sum += previous;
        } else if t == -30 {
            count = previous;
        } else if t >= -25 {
            if first == 0 {
                first = -t;
            } else if -t != first {
                if last != 0 && last != -t {
                    return String::from("no unique solution");
                }
                last = -t;
            }
            if pending {
                subject = -t;
                pending = false;
            }
        } else {
            pending = true;
            if t == -33 {
                ratio = previous;
            } else if t == -34 {
                ratio = 2;
            } else if t == -35 {
                delta = previous;
            } else {
                delta = -previous;
            }
        }
    }
    if last == 0 || (count < 0 && subject == 0) {
        return String::from("no unique solution");
    }
    let mut answer = String::new();
    let mut y = 0;
    while last*y <= sum {
        let x = (sum - last*y) / first;
        let mut ok = first*x + last*y == sum;
        if count >= 0 && x+y != count {
            ok = false;
        }
        if subject == first && x != ratio*y + delta {
            ok = false;
        }
        if subject == last && y != ratio*x + delta {
            ok = false;
        }
        if ok {
            if answer != "" {
                return String::from("no unique solution");
            }
            answer = format!("{} {}", x, y);
        }
        y += 1;
    }
    if answer == "" {
        return String::from("no unique solution");
    }
    return answer;
}`,
});
