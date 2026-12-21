// A 16-bit generator keeps the multiply-add within signed int32.
// Discard incomplete intervals at the upper end before scaling.
export function sampler() {
  let state = 14;
  return (sides) => {
    const width = Math.floor(65536 / sides);
    do {
      state = (25173 * state + 13849) % 65536;
    } while (state >= width * sides);
    return Math.floor(state / width);
  };
}

export const attributes = {
  pageid: 12014,
  revision: 420184,
  expected: [80, 11, 14, 15, 13, 10, 17],
  js: `let state = 14;
let total = 0;
let scores = 0;
let accepted = 0;
while (accepted === 0) {
  scores = 0;
  total = 0;
  let high = 0;
  let place = 1;
  for (let index = 0; index < 6; index++) {
    let smallest = 7;
    let sum = 0;
    for (let die = 0; die < 4; die++) {
      let sample = 65536;
      while (sample >= 65532) {
        state = (state * 25173 + 13849) % 65536;
        sample = state;
      }
      const roll = Math.trunc(sample / 10922) + 1;
      if (roll < smallest) {
        smallest = roll;
      }
      sum += roll;
    }
    const value = sum - smallest;
    if (value >= 15) {
      high++;
    }
    total += value;
    scores += value * place;
    place *= 19;
  }
  if (total >= 75) {
    if (high >= 2) {
      accepted = 1;
    }
  }
}
console.log(total);
for (let position = 0; position < 6; position++) {
  console.log(scores % 19);
  scores = Math.trunc(scores / 19);
}`,
  // Keep the three largest rolls in descending order by insertion.
  python: `state = 14
ready = 0
total = 0
scores = 0
place = 1
while ready == 0:
    total = 0
    scores = 0
    place = 1
    strong = 0
    index = 0
    while index < 6:
        first = 0
        second = 0
        third = 0
        count = 0
        while count < 4:
            product = state * 25173
            product = product + 13849
            state = product % 65536
            if state < 65532:
                roll = state // 10922
                roll = roll + 1
                if roll > first:
                    temp = first
                    first = roll
                    roll = temp
                if roll > second:
                    temp = second
                    second = roll
                    roll = temp
                if roll > third:
                    third = roll
                count = count + 1
        score = first + second
        score = score + third
        scores = scores * 19
        scores = scores + score
        place = place * 19
        total = total + score
        if score > 14:
            strong = strong + 1
        index = index + 1
    if total > 74:
        if strong > 1:
            ready = 1
print(total)
while place > 1:
    place = place // 19
    value = scores // place
    print(value)
    scores = scores % place`,
};

export const nestedSearch = {
  pageid: 2239,
  revision: 419939,
  expected: [12, 8, 3, 5, 2, 8, 13, 20],
  js: `let state = 14;
let top = 0;
let bottom = 0;
for (let line = 0; line < 2; line++) {
  let cells = 0;
  let place = 1;
  for (let index = 0; index < 5; index++) {
    let sample = 65536;
    while (sample >= 65520) {
      state = (state * 25173 + 13849) % 65536;
      sample = state;
    }
    const item = Math.trunc(sample / 3276) + 1;
    cells += item * place;
    place *= 21;
  }
  if (line === 0) {
    top = cells;
  }
  if (line === 1) {
    bottom = cells;
  }
}
let row = 0;
while (row < 2) {
  let entries = top;
  if (row === 1) {
    entries = bottom;
  }
  let col = 0;
  while (col < 5) {
    const value = entries % 21;
    entries = Math.trunc(entries / 21);
    console.log(value);
    if (value === 20) {
      col = 5;
      row = 2;
    }
    col++;
  }
  row++;
}`,
  python: `state = 14
first = 0
second = 0
position = 0
while position < 10:
    temp = state * 25173
    temp = temp + 13849
    state = temp % 65536
    if state < 65520:
        digit = state // 3276
        if position < 5:
            first = first * 20
            first = first + digit
        if position > 4:
            second = second * 20
            second = second + digit
        position = position + 1
rows = 2
while rows > 0:
    row = first
    first = second
    rows = rows - 1
    place = 160000
    while place > 0:
        item = row // place
        row = row % place
        place = place // 20
        value = item + 1
        print(value)
        if value == 20:
            place = 0
            rows = 0`,
};
