import { withText } from './strings.mjs';

// Compute the oracle from the two cycles of the digit permutation and
// the action of rotations and reflections on the five pentagon vertices.
function permute(digit, position) {
  const cycle = [0, 1, 5, 8, 9, 4, 2, 7];
  const orbit = cycle.includes(digit) ? cycle : [3, 6];
  return orbit[(orbit.indexOf(digit) + position) % orbit.length];
}
function product(a, b) {
  const shift = (a + (a < 5 ? b : -b) + 10) % 5;
  return shift + (a < 5 === b < 5 ? 0 : 5);
}
function example(code, generate, verbose) {
  let state = 0;
  const output = [];
  for (const [i, digit] of Array.from(code, Number).reverse().entries()) {
    const row = (i + generate) % 8;
    const value = permute(digit, row);
    const next = product(state, value);
    if (verbose) {
      output.push(row, digit, value, state, next);
    }
    state = next;
  }
  let inverse = 0;
  while (product(state, inverse) !== 0) {
    inverse++;
  }
  output.push(generate ? inverse : Number(state === 0));
  return output;
}
const inputs = [];
const expected = [];
for (const code of ['236', '12345', '123456789012', '000000000000000000001']) {
  const verbose = Number(code.length <= 5);
  const generate = example(code, 1, verbose);
  inputs.push([code, 1, verbose]);
  expected.push(...generate);
  for (const digit of [generate.at(-1), 9]) {
    inputs.push([code + digit, 0, verbose]);
    expected.push(...example(code + digit, 0, verbose));
  }
}

export const verhoeff = withText({
  pageid: 13823,
  revision: 418276,
  name: 'verhoeff',
  inputs,
  expected,
  javascript: `function verhoeff(code, generate, verbose) {
  const permutation = [1,5,7,6,2,8,3,0,9,4];
  const inverse = [0,4,3,2,1,5,6,7,8,9];
  let state = 0;
  let row = generate;
  let index = ut_scalar_length(code);
  if (index === 0) return -1;
  while (index > 0) {
    index--;
    const symbol = ut_scalar_at(code, index);
    let digit = 0;
    while (digit < 10 && ut_scalar_at("0123456789", digit) !== symbol) digit++;
    if (digit === 10) return -1;
    let value = digit;
    for (let j = 0; j < row; j++) value = permutation[value];
    let next = (state + value) % 5;
    if (state >= 5) next = (state + 10 - value) % 5;
    if ((state < 5 && value >= 5) || (state >= 5 && value < 5)) next += 5;
    if (verbose === 1) {
      console.log(row);
      console.log(digit);
      console.log(value);
      console.log(state);
      console.log(next);
    }
    state = next;
    row = (row + 1) % 8;
  }
  if (generate === 1) return inverse[state];
  if (state === 0) return 1;
  return 0;
}`,
  python: `def verhoeff(code, generate, verbose):
    table = [0,1,2,3,4,5,6,7,8,9,1,2,3,4,0,6,7,8,9,5,2,3,4,0,1,7,8,9,5,6,3,4,0,1,2,8,9,5,6,7,4,0,1,2,3,9,5,6,7,8,5,9,8,7,6,0,4,3,2,1,6,5,9,8,7,1,0,4,3,2,7,6,5,9,8,2,1,0,4,3,8,7,6,5,9,3,2,1,0,4,9,8,7,6,5,4,3,2,1,0]
    step = [1,5,7,6,2,8,3,0,9,4]
    size = ut_scalar_length(code)
    if size == 0:
        return -1
    current = 0
    for offset in range(size):
        row = (offset + generate) % 8
        char = ut_scalar_at(code, size - offset - 1)
        digit = 9
        while digit >= 0 and ut_scalar_at("0123456789", digit) != char:
            digit -= 1
        if digit < 0:
            return -1
        column = digit
        for turn in range(row):
            column = step[column]
        result = table[current * 10 + column]
        if verbose == 1:
            print(row)
            print(digit)
            print(column)
            print(current)
            print(result)
        current = result
    if generate == 1:
        check = 0
        while table[current * 10 + check] != 0:
            check += 1
        return check
    if current != 0:
        return 0
    return 1`,
  go: `func verhoeff(code string, generate int, verbose int) int {
    cycle := []int{0,1,5,8,9,4,2,7}
    places := []int{0,1,6,0,5,2,0,7,3,4}
    count := ut_scalar_length(code)
    if count == 0 {
        return -1
    }
    accumulator := 0
    for i := 0; i < count; i++ {
        symbol := ut_scalar_at(code, count - i - 1)
        digit := 0
        for digit < 10 && ut_scalar_at("0123456789", digit) != symbol {
            digit++
        }
        if digit == 10 {
            return -1
        }
        row := (i + generate) % 8
        value := cycle[(places[digit] + row) % 8]
        if digit == 3 || digit == 6 {
            value = digit
            if row % 2 == 1 {
                value = 9 - digit
            }
        }
        before := accumulator
        shift := value % 5
        if before > 4 {
            shift = 5 - shift
        }
        accumulator = (before + shift) % 5
        if (before / 5 + value / 5) % 2 == 1 {
            accumulator += 5
        }
        if verbose == 1 {
            fmt.Println(row)
            fmt.Println(digit)
            fmt.Println(value)
            fmt.Println(before)
            fmt.Println(accumulator)
        }
    }
    if generate == 0 {
        if accumulator == 0 {
            return 1
        }
        return 0
    }
    if accumulator > 0 && accumulator < 5 {
        return 5 - accumulator
    }
    return accumulator
}`,
  rust: `fn verhoeff(code: &str, generate: i64, verbose: i64) -> i64 {
    let shifts = vec![0,1,2,3,4,5,6,7,8,9,1,5,7,6,2,8,3,0,9,4,5,8,0,3,7,9,6,1,4,2,8,9,1,6,0,4,3,5,2,7,9,4,5,3,1,2,6,8,7,0,4,2,8,6,5,7,3,9,0,1,2,7,9,3,8,0,6,4,1,5,7,0,4,6,9,1,3,2,5,8];
    let mut pos = ut_scalar_length(code);
    if pos == 0 {
        return -1;
    }
    let mut row = generate;
    let mut state = 0;
    while pos > 0 {
        pos -= 1;
        let token = ut_scalar_at(code, pos);
        let mut digit = 0;
        while digit < 10 && token != ut_scalar_at("0123456789", digit) {
            digit += 1;
        }
        if digit > 9 {
            return -1;
        }
        let value = shifts[(10 * row + digit) as usize];
        let old = state;
        if old < 5 {
            state = (old + value) % 5;
            if value > 4 {
                state += 5;
            }
        } else {
            state = (old + 5 - value) % 5;
            if value < 5 {
                state += 5;
            }
        }
        if verbose == 1 {
            println!("{}", row);
            println!("{}", digit);
            println!("{}", value);
            println!("{}", old);
            println!("{}", state);
        }
        row = (row + 1) % 8;
    }
    if generate == 1 {
        if state < 5 {
            return (5 - state) % 5;
        }
        return state;
    }
    if state == 0 {
        return 1;
    }
    return 0;
}`,
});
