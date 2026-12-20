// A 3 by 3 interior with permanently empty off-grid neighbors. Update all
// cells simultaneously, using one draw per cell regardless of its state.
function generations() {
  let seed = 47;
  let board = Array(9).fill(0);
  const trace = [];
  for (let t = 0; t <= 10; t++) {
    board = board.map((state, i) => {
      seed = (seed * 141 + 97) % 1000;
      if (t === 0) {
        return Number(seed < 500);
      }
      if (state === 0) {
        return Number(seed < 250);
      }
      if (state === 2) {
        return 0;
      }
      for (let y = -1; y <= 1; y++) {
        for (let x = -1; x <= 1; x++) {
          const column = (i % 3) + x;
          const row = Math.floor(i / 3) + y;
          if (column >= 0 && column < 3 && board[3 * row + column] === 2) {
            return 2;
          }
        }
      }
      return seed < 100 ? 2 : 1;
    });
    trace.push(...board);
  }
  return trace;
}

export const forest = {
  pageid: 5285,
  revision: 420436,
  expected: generations(),
  js: `let seed = 47;
let board = 0;
for (let time = 0; time <= 10; time++) {
  let next = 0;
  let scale = 1;
  let growth = 250;
  if (time === 0) {
    growth = 500;
  }
  for (let i = 0; i < 9; i++) {
    seed = (seed * 141 + 97) % 1000;
    const state = Math.trunc(board / scale) % 3;
    let value = 0;
    if (state === 0 && seed < growth) {
      value = 1;
    }
    if (state === 1) {
      value = 1;
      if (seed < 100) {
        value = 2;
      }
      let scan = board;
      for (let j = 0; j < 9; j++) {
        const dx = i % 3 - j % 3;
        const dy = Math.trunc(i / 3) - Math.trunc(j / 3);
        if (scan % 3 === 2 && dx * dx + dy * dy < 3) {
          value = 2;
        }
        scan = Math.trunc(scan / 3);
      }
    }
    console.log(value);
    next += scale * value;
    scale *= 3;
  }
  board = next;
}`,
  python: `seed = 47
trees = 0
fire = 0
growth = 500
time = 0
while time <= 10:
    green = 0
    burning = 0
    bit = 1
    i = 0
    while i < 9:
        product = seed * 141
        shift = product + 97
        seed = shift % 1000
        alive = trees % 2
        trees = trees // 2
        bits = fire // bit
        hot = bits % 2
        state = 0
        if alive == 0:
            if hot == 0:
                if seed < growth:
                    state = 1
        if alive == 1:
            state = 1
            if seed < 100:
                state = 2
            column = i % 3
            row = i // 3
            fuel = fire
            j = 0
            while fuel > 0:
                flame = fuel % 2
                if flame == 1:
                    x = j % 3
                    y = j // 3
                    a = x - column
                    b = y - row
                    dx = a + 2
                    dy = b + 2
                    if dx > 0:
                        if dx < 4:
                            if dy > 0:
                                if dy < 4:
                                    state = 2
                j = j + 1
                fuel = fuel // 2
        if state == 1:
            green = green + bit
        if state == 2:
            burning = burning + bit
        print(state)
        bit = bit * 2
        i = i + 1
    trees = green
    fire = burning
    growth = 250
    time = time + 1`,
};
