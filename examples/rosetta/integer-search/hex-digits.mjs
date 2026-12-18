// Every solution uses only 0..9 in base sixteen. Enumerate those spellings
// in numeric order, stopping just before hexadecimal 186a0 (100,000).
function expected() {
  const values = [];
  const digits = (n, base) => [...new Set(n.toString(base))].sort().join('');
  for (let n = 0; n < 100000; n++) {
    if (digits(n, 10) === digits(n, 16)) {
      values.push(n);
    }
  }
  return values;
}

export const hexDigits = {
  pageid: 13667,
  revision: 420737,
  expected: expected(),
  // Replace each decimal place value by its hexadecimal counterpart.
  // Compare the two sets by checking containment in both directions.
  js: `let spelling = 0;
while (spelling < 18670) {
  const value = spelling + Math.trunc(spelling / 10) * 6 + Math.trunc(spelling / 100) * 96 + Math.trunc(spelling / 1000) * 1536 + Math.trunc(spelling / 10000) * 24576;
  let left = value;
  let right = spelling;
  let valid = 1;
  let turn = 0;
  while (turn < 2 && valid === 1) {
    while (left > 0 && valid === 1) {
      const digit = left % 10;
      let rest = right;
      while (rest > 0 && rest % 10 !== digit) {
        rest = Math.trunc(rest / 10);
      }
      if (rest === 0) {
        valid = 0;
      }
      left = Math.trunc(left / 10);
    }
    left = spelling;
    right = value;
    turn++;
  }
  if (valid === 1) {
    console.log(value);
  }
  spelling++;
}`,
  // Advance the actual number in base sixteen, carrying when a position
  // reaches ten. Pad the decimal spelling with copies of its last digit.
  python: `value = 0
while value < 100000:
    units = value % 10
    padded = value
    if value > 0:
        while padded < 10000:
            padded = padded * 10
            padded = padded + units
    other = padded // 10
    second = other % 10
    other = other // 10
    third = other % 10
    other = other // 10
    fourth = other % 10
    fifth = other // 10
    rest = value
    valid = 1
    while rest > 0:
        digit = rest % 16
        product = digit - units
        delta = digit - second
        product = product * delta
        delta = digit - third
        product = product * delta
        delta = digit - fourth
        product = product * delta
        delta = digit - fifth
        product = product * delta
        rest = rest // 16
        if product != 0:
            rest = 0
            valid = 0
    if valid == 1:
        rest = value
        while rest > 0:
            digit = rest % 10
            other = value
            found = 0
            while other > 0:
                delta = other % 16
                if delta == digit:
                    found = 1
                other = other // 16
            if found == 0:
                valid = 0
            rest = rest // 10
    if valid == 1:
        print(value)
    value = value + 1
    digit = value % 16
    if digit == 10:
        value = value + 6
        digit = value % 256
        if digit == 160:
            value = value + 96
            digit = value % 4096
            if digit == 2560:
                value = value + 1536
                digit = value % 65536
                if digit == 40960:
                    value = value + 24576`,
};
