// The oracle keeps three independent sets of attacked lines. The two
// portable programs instead compare each candidate to the partial board.
function solutions(
  prefix = '',
  columns = new Set(),
  rising = new Set(),
  falling = new Set()
) {
  const row = prefix.length;
  if (row === 8) {
    return [Number(prefix)];
  }
  const found = [];
  for (let col = 1; col <= 8; col++) {
    if (
      !columns.has(col) &&
      !rising.has(col + row) &&
      !falling.has(col - row)
    ) {
      found.push(
        ...solutions(
          prefix + col,
          new Set(columns).add(col),
          new Set(rising).add(col + row),
          new Set(falling).add(col - row)
        )
      );
    }
  }
  return found;
}

export const queens = {
  pageid: 2646,
  revision: 420272,
  expected: solutions(),
  js: `let board = 0;
let col = 1;
let running = 1;
while (running === 1) {
  if (col > 8) {
    if (board === 0) {
      running = 0;
    }
    col = board % 10 + 1;
    board = Math.trunc(board / 10);
  } else {
    let rest = board;
    let gap = 1;
    let safe = 1;
    while (rest > 0) {
      const delta = rest % 10 - col;
      if (delta === 0 || delta === gap || delta + gap === 0) {
        safe = 0;
        rest = 0;
      }
      rest = Math.trunc(rest / 10);
      gap++;
    }
    if (safe === 1) {
      const next = board * 10 + col;
      if (next > 10000000) {
        console.log(next);
      } else {
        board = next;
        col = 0;
      }
    }
    col++;
  }
}`,
  // A candidate includes its trial column. Increase its last digit if
  // attacked, append a digit when safe, and carry at the end of a row.
  python: `trial = 1
while trial != 9:
    column = trial % 10
    previous = trial // 10
    gap = 1
    safe = 1
    while previous > 0:
        other = previous % 10
        delta = column - other
        square = delta * delta
        limit = gap * gap
        if square == 0:
            safe = 0
        if square == limit:
            safe = 0
        previous = previous // 10
        gap = gap + 1
    if safe == 1:
        if trial > 10000000:
            print(trial)
            safe = 0
    if safe == 1:
        trial = trial * 10
    trial = trial + 1
    last = trial % 10
    while last == 9:
        if trial > 9:
            trial = trial // 10
            trial = trial + 1
        last = trial % 10
        if trial == 9:
            last = 0`,
};
