import { withText } from './strings.mjs';
// The reproducible 16-bit generator has a full period. Every starting
// position is reachable. The task does not require uniform probabilities.
// Independently enumerate all placements via the currently vacant files.
function positions() {
  const all = [];
  for (let pair = 0; pair < 10; pair++) {
    for (let queen = 0; queen < 6; queen++) {
      for (let odd = 1; odd < 8; odd += 2) {
        for (let even = 0; even < 8; even += 2) {
          const rank = Array(8).fill('');
          rank[even] = rank[odd] = 'B';
          const vacant = rank.flatMap((c, i) => (c ? [] : [i]));
          rank[vacant.splice(queen, 1)[0]] = 'Q';
          const pairs = vacant.flatMap((a, i) =>
            vacant.slice(i + 1).map((b) => [a, b])
          );
          for (const i of pairs[pair]) {
            rank[i] = 'N';
          }
          const pieces = ['R', 'K', 'R'];
          all.push(rank.map((c) => c || pieces.shift()).join(''));
        }
      }
    }
  }
  if (new Set(all).size !== 960) {
    throw new Error('Duplicate Chess960 placement');
  }
  return all;
}
function advance(seed) {
  return (seed * 25173 + 13849) % 65536;
}
const all = positions();
const seeds = [0, 1, 5, 21, 386, 413, 999, 31249, 32767, 50000, 65535];
const chess = withText({
  pageid: 10143,
  revision: 417336,
  name: 'back_rank',
  inputs: seeds.map((seed) => [seed]),
  expected: seeds.map((seed) => all[advance(seed) % 960]),
  javascript: `function back_rank(seed) {
  const index = (seed * 25173 + 13849) % 65536 % 960;
  const dark = index % 4 * 2;
  const light = Math.floor(index / 4) % 4 * 2 + 1;
  const queen = Math.floor(index / 16) % 6;
  const pair = Math.floor(index / 96);
  const first = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3];
  const second = [1, 2, 3, 4, 2, 3, 4, 3, 4, 4];
  let out = "";
  let vacant = 0;
  let slot = 0;
  let other = 0;
  for (let i = 0; i < 8; i++) {
    if (i === dark || i === light) {
      out += "B";
    } else {
      if (vacant === queen) {
        out += "Q";
      } else {
        if (slot === first[pair] || slot === second[pair]) {
          out += "N";
        } else {
          out += ut_scalar_at("RKR", other);
          other++;
        }
        slot++;
      }
      vacant++;
    }
  }
  return out;
}`,
  python: `def back_rank(seed):
    index = (seed * 25173 + 13849) % 65536 % 960
    dark = index % 4 * 2
    light = index // 4 % 4 * 2 + 1
    queen = index // 16 % 6
    pair = index // 96
    first = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3]
    second = [1, 2, 3, 4, 2, 3, 4, 3, 4, 4]
    out = ""
    vacant = 0
    slot = 0
    other = 0
    for i in range(8):
        if i == dark or i == light:
            out += "B"
        else:
            if vacant == queen:
                out += "Q"
            else:
                if slot == first[pair] or slot == second[pair]:
                    out += "N"
                else:
                    out += ut_scalar_at("RKR", other)
                    other += 1
                slot += 1
            vacant += 1
    return out`,
  go: `func back_rank(seed int) string {
  index := (seed * 25173 + 13849) % 65536 % 960
  dark := index % 4 * 2
  light := index / 4 % 4 * 2 + 1
  queen := index / 16 % 6
  pair := index / 96
  first := []int{0, 0, 0, 0, 1, 1, 1, 2, 2, 3}
  second := []int{1, 2, 3, 4, 2, 3, 4, 3, 4, 4}
  out := ""
  vacant := 0
  slot := 0
  other := 0
  for i := 0; i < 8; i++ {
    if i == dark || i == light {
      out += "B"
    } else {
      if vacant == queen {
        out += "Q"
      } else {
        if slot == first[pair] || slot == second[pair] {
          out += "N"
        } else {
          out += ut_scalar_at("RKR", other)
          other++
        }
        slot++
      }
      vacant++
    }
  }
  return out
}`,
  rust: `fn back_rank(seed: i64) -> String {
  let index = (seed * 25173 + 13849) % 65536 % 960;
  let dark = index % 4 * 2;
  let light = index / 4 % 4 * 2 + 1;
  let queen = index / 16 % 6;
  let pair = index / 96;
  let first = vec![0, 0, 0, 0, 1, 1, 1, 2, 2, 3];
  let second = vec![1, 2, 3, 4, 2, 3, 4, 3, 4, 4];
  let mut out = String::new();
  let mut vacant = 0;
  let mut slot = 0;
  let mut other = 0;
  for i in 0..8 {
    if i == dark || i == light {
      out.push_str("B");
    } else {
      if vacant == queen {
        out.push_str("Q");
      } else {
        if slot == first[pair as usize] || slot == second[pair as usize] {
          out.push_str("N");
        } else {
          out.push_str(&ut_scalar_at("RKR", other));
          other += 1;
        }
        slot += 1;
      }
      vacant += 1;
    }
  }
  return out;
}`,
});
// Sparse-board oracle. Choose representative starting seeds spanning
// two through 32 pieces, with rejection for adjacent kings and promotion.
const fenSeeds = [28, 33, 51, 98, 124, 20, 25];
function position(seed) {
  let state = advance(seed);
  const total = (state % 31) + 2;
  const board = new Map();
  while (board.size < total) {
    state = advance(state);
    const square = state >>> 10;
    if (board.has(square)) {
      continue;
    }
    const piece = ['K', 'k'][board.size] ?? 'PNBRQpnbrq'[state % 10];
    if ((piece === 'P' && square < 8) || (piece === 'p' && square >= 56)) {
      continue;
    }
    if (piece === 'k') {
      const [white] = board.keys();
      if (
        Math.max(
          Math.abs((white % 8) - (square % 8)),
          Math.abs((white >> 3) - (square >> 3))
        ) <= 1
      ) {
        continue;
      }
    }
    board.set(square, piece);
  }
  const cells = Array.from({ length: 64 }, (_, i) => board.get(i) ?? '.').join(
    ''
  );
  return `${cells
    .match(/.{8}/g)
    .join('/')
    .replace(/\.+/g, (gap) => String(gap.length))} w - - 0 1`;
}
const fen = withText({
  pageid: 10882,
  revision: 420000,
  name: 'position',
  inputs: fenSeeds.map((seed) => [seed]),
  expected: fenSeeds.map(position),
  javascript: `function position(seed) {
  let state = (seed * 25173 + 13849) % 65536;
  const total = state % 31 + 2;
  const board = new Array(64).fill(0);
  let count = 0;
  let king = 0;
  while (count < total) {
    state = (state * 25173 + 13849) % 65536;
    const square = Math.floor(state / 1024);
    let piece = state % 10 + 3;
    if (count === 0) {
      piece = 1;
      king = square;
    } else if (count === 1) {
      piece = 2;
      const dx = square % 8 - king % 8;
      const dy = Math.floor(square / 8) - Math.floor(king / 8);
      if (dx * dx + dy * dy <= 2) {
        piece = 0;
      }
    } else if ((piece === 3 && square < 8) || (piece === 8 && square >= 56)) {
      piece = 0;
    }
    if (piece > 0 && board[square] === 0) {
      board[square] = piece;
      count++;
    }
  }
  let out = "";
  let empty = 0;
  for (let i = 0; i < 64; i++) {
    if (board[i] === 0) {
      empty++;
    }
    if (empty > 0 && (board[i] > 0 || i % 8 === 7)) {
      out += ut_scalar_at("012345678", empty);
      empty = 0;
    }
    if (board[i] > 0) {
      out += ut_scalar_at(".KkPNBRQpnbrq", board[i]);
    }
    if (i % 8 === 7 && i < 63) {
      out += "/";
    }
  }
  return out + " w - - 0 1";
}`,
  python: `def position(seed):
    state = (seed * 25173 + 13849) % 65536
    total = state % 31 + 2
    board = [0] * 64
    count = 0
    king = 0
    while count < total:
        state = (state * 25173 + 13849) % 65536
        square = state // 1024
        piece = state % 10 + 3
        if count == 0:
            piece = 1
            king = square
        elif count == 1:
            piece = 2
            dx = square % 8 - king % 8
            dy = square // 8 - king // 8
            if dx * dx + dy * dy <= 2:
                piece = 0
        elif (piece == 3 and square < 8) or (piece == 8 and square >= 56):
            piece = 0
        if piece > 0 and board[square] == 0:
            board[square] = piece
            count += 1
    out = ""
    empty = 0
    for i in range(64):
        if board[i] == 0:
            empty += 1
        if empty > 0 and (board[i] > 0 or i % 8 == 7):
            out += ut_scalar_at("012345678", empty)
            empty = 0
        if board[i] > 0:
            out += ut_scalar_at(".KkPNBRQpnbrq", board[i])
        if i % 8 == 7 and i < 63:
            out += "/"
    return out + " w - - 0 1"`,
  go: `func position(seed int) string {
  state := (seed * 25173 + 13849) % 65536
  total := state % 31 + 2
  board := make([]int, 64)
  count := 0
  king := 0
  for count < total {
    state = (state * 25173 + 13849) % 65536
    square := state / 1024
    piece := state % 10 + 3
    if count == 0 {
      piece = 1
      king = square
    } else if count == 1 {
      piece = 2
      dx := square % 8 - king % 8
      dy := square / 8 - king / 8
      if dx * dx + dy * dy <= 2 {
        piece = 0
      }
    } else if (piece == 3 && square < 8) || (piece == 8 && square >= 56) {
      piece = 0
    }
    if piece > 0 && board[square] == 0 {
      board[square] = piece
      count++
    }
  }
  out := ""
  empty := 0
  for i := 0; i < 64; i++ {
    if board[i] == 0 {
      empty++
    }
    if empty > 0 && (board[i] > 0 || i % 8 == 7) {
      out += ut_scalar_at("012345678", empty)
      empty = 0
    }
    if board[i] > 0 {
      out += ut_scalar_at(".KkPNBRQpnbrq", board[i])
    }
    if i % 8 == 7 && i < 63 {
      out += "/"
    }
  }
  return out + " w - - 0 1"
}`,
  rust: `fn position(seed: i64) -> String {
  let mut state = (seed * 25173 + 13849) % 65536;
  let total = state % 31 + 2;
  let mut board = vec![0; 64];
  let mut count = 0;
  let mut king = 0;
  while count < total {
    state = (state * 25173 + 13849) % 65536;
    let square = state / 1024;
    let mut piece = state % 10 + 3;
    if count == 0 {
      piece = 1;
      king = square;
    } else if count == 1 {
      piece = 2;
      let dx = square % 8 - king % 8;
      let dy = square / 8 - king / 8;
      if dx * dx + dy * dy <= 2 {
        piece = 0;
      }
    } else if (piece == 3 && square < 8) || (piece == 8 && square >= 56) {
      piece = 0;
    }
    if piece > 0 && board[square as usize] == 0 {
      board[square as usize] = piece;
      count += 1;
    }
  }
  let mut out = String::new();
  let mut empty = 0;
  for i in 0..64 {
    if board[i as usize] == 0 {
      empty += 1;
    }
    if empty > 0 && (board[i as usize] > 0 || i % 8 == 7) {
      out.push_str(&ut_scalar_at("012345678", empty));
      empty = 0;
    }
    if board[i as usize] > 0 {
      out.push_str(&ut_scalar_at(".KkPNBRQpnbrq", board[i as usize]));
    }
    if i % 8 == 7 && i < 63 {
      out.push_str("/");
    }
  }
  out.push_str(" w - - 0 1");
  return out;
}`,
});
export const chessPositions = [chess, fen];
