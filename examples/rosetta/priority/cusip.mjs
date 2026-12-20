import { withText } from './strings.mjs';

// Expected check digits are supplied independently of the programs.
// The last two pairs exercise special characters and a zero check digit.
export const cusip = withText({
  pageid: 11585,
  revision: 420233,
  name: 'cusip',
  inputs: [
    ['037833100'],
    ['17275R102'],
    ['38259P508'],
    ['594918104'],
    ['68389X106'],
    ['68389X105'],
    ['*@#000009'],
    ['*@#000008'],
    ['000000000'],
    ['000000001'],
  ],
  predicates: true,
  expected: [1, 1, 1, 1, 0, 1, 1, 0, 1, 0],
  javascript: `function cusip(code) {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#";
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const letter = ut_scalar_at(code, i);
    let value = 0;
    while (value < 39 && ut_scalar_at(alphabet, value) !== letter) {
      value++;
    }
    if (value === 39) {
      return false;
    }
    if (i % 2 === 1) {
      value *= 2;
    }
    sum += Math.floor(value / 10) + value % 10;
  }
  return ut_scalar_at(code, 8) === ut_scalar_at(alphabet, (10 - sum % 10) % 10);
}`,
  python: `def cusip(symbols):
    table = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#"
    total = 0
    pos = 8
    while pos >= 0:
        item = ut_scalar_at(symbols, pos)
        index = 38
        while index >= 0 and ut_scalar_at(table, index) != item:
            index -= 1
        if index < 0 or (pos == 8 and index >= 10):
            return False
        product = index * (1 + pos % 2)
        total += product % 10 + product // 10
        pos -= 1
    return total % 10 == 0`,
  go: `func cusip(text string) bool {
    symbols := "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#"
    total := 0
    weight := 1
    for pos := 0; pos < 8; pos++ {
        symbol := ut_scalar_at(text, pos)
        digit := 0
        for digit < 39 && symbol != ut_scalar_at(symbols, digit) {
            digit++
        }
        if digit > 38 {
            return false
        }
        number := digit * weight
        total += number / 10
        total += number % 10
        weight = 3 - weight
    }
    expected := (10 - total % 10) % 10
    return ut_scalar_at(symbols, expected) == ut_scalar_at(text, 8)
}`,
  rust: `fn cusip(input: &str) -> bool {
    let alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#";
    let mut checksum: i64 = 0;
    for n in 0..8 {
        let c = ut_scalar_at(input, n);
        let mut rank: i64 = 0;
        while rank < 39 && ut_scalar_at(alphabet, rank) != c {
            rank += 1;
        }
        if rank == 39 {
            return false;
        }
        let scaled = rank + rank * (n % 2);
        checksum += scaled % 10;
        checksum += scaled / 10;
    }
    let mut check = 0;
    while (checksum + check) % 10 != 0 {
        check += 1;
    }
    return ut_scalar_at(input, 8) == ut_scalar_at(alphabet, check);
}`,
});
