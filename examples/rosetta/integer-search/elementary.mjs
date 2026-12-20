// A leading 1 preserves the zeros on the left side of each printed row.
function rows(rule, state, steps) {
  const result = [];
  for (let step = 0; step < steps; step++) {
    result.push(Number(`1${state.join('')}`));
    const wrapped = [state.at(-1), ...state, state[0]];
    state = state.map(
      (_, i) =>
        (rule >> Number.parseInt(wrapped.slice(i, i + 3).join(''), 2)) & 1
    );
  }
  return result;
}

export const elementary = {
  pageid: 9970,
  revision: 420573,
  expected: [
    ...rows(30, [1, 0, 0, 0, 0, 0, 0, 0], 8),
    ...rows(110, [1, 0, 0, 1, 0, 0, 1, 0], 8),
  ],
  // Update by lookup in the binary rule table, rolling the neighborhood
  // across the state. The lowest bit represents the leftmost cell.
  js: `const width = 8;
let boundary = 1;
for (let index = 1; index < width; index++) {
  boundary *= 2;
}
for (let example = 0; example < 2; example++) {
  let rule = 30;
  let state = 1;
  if (example === 1) {
    rule = 110;
    state = 73;
  }
  for (let generation = 0; generation < 8; generation++) {
    let source = state;
    let left = Math.trunc(state / boundary);
    let next = 0;
    let place = 1;
    let line = 1;
    for (let cell = 0; cell < width; cell++) {
      const current = source % 2;
      source = Math.trunc(source / 2);
      let right = source % 2;
      if (cell === width - 1) {
        right = state % 2;
      }
      const pattern = 4 * left + 2 * current + right;
      let table = rule;
      for (let i = 0; i < pattern; i++) {
        table = Math.trunc(table / 2);
      }
      next += (table % 2) * place;
      left = current;
      place *= 2;
      line = line * 10 + current;
    }
    console.log(line);
    state = next;
  }
}`,
  // The other layout stores the left edge in the highest bit. Surround
  // the state with both wrap cells and extract three-bit windows.
  python: `width = 8
top = 1
index = 1
while index < width:
    top = top * 2
    index = index + 1
sample = 0
while sample < 2:
    rule = 30
    state = 128
    if sample == 1:
        rule = 110
        state = 146
    generation = 0
    while generation < 8:
        first = state // top
        last = state % 2
        buffer = last * top
        buffer = buffer * 2
        buffer = buffer + state
        buffer = buffer * 2
        buffer = buffer + first
        line = 1
        power = top
        result = 0
        while power > 0:
            window = buffer // power
            pattern = window % 8
            middle = pattern // 2
            digit = middle % 2
            line = line * 10
            line = line + digit
            offset = 1
            while pattern > 0:
                offset = offset * 2
                pattern = pattern - 1
            table = rule // offset
            value = table % 2
            result = result * 2
            result = result + value
            power = power // 2
        print(line)
        state = result
        generation = generation + 1
    sample = sample + 1`,
};
