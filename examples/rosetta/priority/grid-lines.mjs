// The pinned statement explicitly asks only for down and right.
const matrix = [
  8, 2, 22, 97, 38, 15, 0, 40, 0, 75, 4, 5, 7, 78, 52, 12, 50, 77, 91, 8, 49,
  49, 99, 40, 17, 81, 18, 57, 60, 87, 17, 40, 98, 43, 69, 48, 4, 56, 62, 0, 81,
  49, 31, 73, 55, 79, 14, 29, 93, 71, 40, 67, 53, 88, 30, 3, 49, 13, 36, 65, 52,
  70, 95, 23, 4, 60, 11, 42, 69, 24, 68, 56, 1, 32, 56, 71, 37, 2, 36, 91, 22,
  31, 16, 71, 51, 67, 63, 89, 41, 92, 36, 54, 22, 40, 40, 28, 66, 33, 13, 80,
  24, 47, 32, 60, 99, 3, 45, 2, 44, 75, 33, 53, 78, 36, 84, 20, 35, 17, 12, 50,
  32, 98, 81, 28, 64, 23, 67, 10, 26, 38, 40, 67, 59, 54, 70, 66, 18, 38, 64,
  70, 67, 26, 20, 68, 2, 62, 12, 20, 95, 63, 94, 39, 63, 8, 40, 91, 66, 49, 94,
  21, 24, 55, 58, 5, 66, 73, 99, 26, 97, 17, 78, 78, 96, 83, 14, 88, 34, 89, 63,
  72, 21, 36, 23, 9, 75, 0, 76, 44, 20, 45, 35, 14, 0, 61, 33, 97, 34, 31, 33,
  95, 78, 17, 53, 28, 22, 75, 31, 67, 15, 94, 3, 80, 4, 62, 16, 14, 9, 53, 56,
  92, 16, 39, 5, 42, 96, 35, 31, 47, 55, 58, 88, 24, 0, 17, 54, 24, 36, 29, 85,
  57, 86, 56, 0, 48, 35, 71, 89, 7, 5, 44, 44, 37, 44, 60, 21, 58, 51, 54, 17,
  58, 19, 80, 81, 68, 5, 94, 47, 69, 28, 73, 92, 13, 86, 52, 17, 77, 4, 89, 55,
  40, 4, 52, 8, 83, 97, 35, 99, 16, 7, 97, 57, 32, 16, 26, 26, 79, 33, 27, 98,
  66, 88, 36, 68, 87, 57, 62, 20, 72, 3, 46, 33, 67, 46, 55, 12, 32, 63, 93, 53,
  69, 4, 42, 16, 73, 38, 25, 39, 11, 24, 94, 72, 18, 8, 46, 29, 32, 40, 62, 76,
  36, 20, 69, 36, 41, 72, 30, 23, 88, 34, 62, 99, 69, 82, 67, 59, 85, 74, 4, 36,
  16, 20, 73, 35, 29, 78, 31, 90, 1, 74, 31, 49, 71, 48, 86, 81, 16, 23, 57, 5,
  54, 1, 70, 54, 71, 83, 51, 54, 69, 16, 92, 33, 48, 61, 43, 52, 1, 89, 19, 67,
  48,
];
const grids = [
  [matrix, 20, 4],
  [[9, 1, 1, 1, 9, 1, 1, 1, 9], 3, 3],
  [[2, 1, 4, 0, 9, 1], 2, 2],
  [[1, 8, 7, 3, 2, 4], 3, 2],
];
const grid = {
  pageid: 13943,
  revision: 420844,
  name: 'largest',
  inputs: grids,
  expected: grids.map(([values, width, span]) => {
    const rows = Array.from({ length: values.length / width }, (_, i) =>
      values.slice(i * width, (i + 1) * width)
    );
    const columns = rows[0].map((_, i) => rows.map((row) => row[i]));
    return Math.max(
      ...rows
        .concat(columns)
        .flatMap((line) =>
          line
            .slice(span - 1)
            .map((_, i) => line.slice(i, i + span).reduce((a, b) => a * b, 1))
        )
    );
  }),
  javascript: `function largest(values, width, span) {
  let best = 0;
  for (let i = 0; i < values.length; i++) {
    let right = 1;
    let down = 1;
    for (let k = 0; k < span; k++) {
      if (i % width + k < width) {
        right *= values[i + k];
      } else {
        right = 0;
      }
      if (i + k * width < values.length) {
        down *= values[i + k * width];
      } else {
        down = 0;
      }
    }
    if (right > best) {
      best = right;
    }
    if (down > best) {
      best = down;
    }
  }
  return best;
}`,
  python: `def largest(values, width, span):
    best = 0
    for i in range(len(values)):
        right = 1
        down = 1
        for k in range(span):
            if i % width + k < width:
                right *= values[i + k]
            else:
                right = 0
            if i + k * width < len(values):
                down *= values[i + k * width]
            else:
                down = 0
        if right > best:
            best = right
        if down > best:
            best = down
    return best`,
  go: `func largest(values []int, width int, span int) int {
  best := 0
  for i := 0; i < len(values); i++ {
    right := 1
    down := 1
    for k := 0; k < span; k++ {
      if i % width + k < width {
        right *= values[i + k]
      } else {
        right = 0
      }
      if i + k * width < len(values) {
        down *= values[i + k * width]
      } else {
        down = 0
      }
    }
    if right > best {
      best = right
    }
    if down > best {
      best = down
    }
  }
  return best
}`,
  rust: `fn largest(values: Vec<i64>, width: i64, span: i64) -> i64 {
  let mut best = 0;
  for i in 0..values.len() as i64 {
    let mut right = 1;
    let mut down = 1;
    for k in 0..span {
      if i % width + k < width {
        right *= values[(i + k) as usize];
      } else {
        right = 0;
      }
      if i + k * width < values.len() as i64 {
        down *= values[(i + k * width) as usize];
      } else {
        down = 0;
      }
    }
    if right > best {
      best = right;
    }
    if down > best {
      best = down;
    }
  }
  return best;
}`,
};

const blocks = [
  [5, [2, 1]],
  [5, []],
  [10, [8]],
  [15, [2, 3, 2, 3]],
  [5, [2, 3]],
  [7, [2, 1, 2]],
];
function placements(size, groups) {
  if (!groups.length) {
    return ['.'.repeat(size)];
  }
  const [width, ...rest] = groups;
  const rows = [];
  for (let gap = 0; gap + width + Number(rest.length > 0) <= size; gap++) {
    const start =
      '.'.repeat(gap) + '#'.repeat(width) + (rest.length ? '.' : '');
    for (const tail of placements(size - start.length, rest)) {
      rows.push(start + tail);
    }
  }
  return rows;
}
// Each block moves by a nondecreasing amount from its leftmost position.
// Advance those offsets as an odometer, keeping mandatory gaps intact.
const nonoblock = {
  pageid: 10078,
  revision: 418571,
  name: 'positions',
  inputs: blocks,
  expected: blocks.map(([size, groups]) => {
    const rows = placements(size, groups);
    return [...rows, `count ${rows.length}`].join('\n');
  }),
  javascript: `function positions(size, blocks) {
  const n = blocks.length;
  const shift = new Array(n).fill(0);
  let spare = size - n + 1;
  for (let i = 0; i < n; i++) {
    spare -= blocks[i];
  }
  let count = 0;
  let out = "";
  let pivot = n;
  while (spare >= 0 && pivot >= 0) {
    let cursor = 0;
    let base = 0;
    for (let j = 0; j < n; j++) {
      while (cursor < base + shift[j]) {
        out += ".";
        cursor++;
      }
      for (let k = 0; k < blocks[j]; k++) {
        out += "#";
        cursor++;
      }
      base += blocks[j] + 1;
    }
    while (cursor < size) {
      out += ".";
      cursor++;
    }
    out += "\\n";
    count++;
    pivot = n - 1;
    while (pivot >= 0 && shift[pivot] === spare) {
      pivot--;
    }
    if (pivot >= 0) {
      const next = shift[pivot] + 1;
      for (let p = pivot; p < n; p++) {
        shift[p] = next;
      }
    }
  }
  return \`\${out}count \${count}\`;
}`,
  python: `def positions(size, blocks):
    n = len(blocks)
    shift = [0] * n
    spare = size - n + 1
    for i in range(n):
        spare -= blocks[i]
    count = 0
    out = ""
    pivot = n
    while spare >= 0 and pivot >= 0:
        cursor = 0
        base = 0
        for j in range(n):
            while cursor < base + shift[j]:
                out += "."
                cursor += 1
            for k in range(blocks[j]):
                out += "#"
                cursor += 1
            base += blocks[j] + 1
        while cursor < size:
            out += "."
            cursor += 1
        out += "\\n"
        count += 1
        pivot = n - 1
        while pivot >= 0 and shift[pivot] == spare:
            pivot -= 1
        if pivot >= 0:
            offset = shift[pivot] + 1
            for p in range(pivot, n):
                shift[p] = offset
    return f"{out}count {count}"`,
  go: `func positions(size int, blocks []int) string {
  n := len(blocks)
  shift := make([]int, n)
  spare := size - n + 1
  for i := 0; i < n; i++ {
    spare -= blocks[i]
  }
  count := 0
  out := ""
  pivot := n
  for spare >= 0 && pivot >= 0 {
    cursor := 0
    base := 0
    for j := 0; j < n; j++ {
      for cursor < base + shift[j] {
        out += "."
        cursor++
      }
      for k := 0; k < blocks[j]; k++ {
        out += "#"
        cursor++
      }
      base += blocks[j] + 1
    }
    for cursor < size {
      out += "."
      cursor++
    }
    out += "\\n"
    count++
    pivot = n - 1
    for pivot >= 0 && shift[pivot] == spare {
      pivot--
    }
    if pivot >= 0 {
      next := shift[pivot] + 1
      for p := pivot; p < n; p++ {
        shift[p] = next
      }
    }
  }
  return fmt.Sprintf("%vcount %v", out, count)
}`,
  rust: `fn positions(size: i64, blocks: Vec<i64>) -> String {
  let n = blocks.len() as i64;
  let mut shift = vec![0; n as usize];
  let mut spare = size - n + 1;
  for i in 0..n {
    spare -= blocks[i as usize];
  }
  let mut count = 0;
  let mut out = String::new();
  let mut pivot = n;
  while spare >= 0 && pivot >= 0 {
    let mut cursor = 0;
    let mut base = 0;
    for j in 0..n {
      while cursor < base + shift[j as usize] {
        out.push_str(".");
        cursor += 1;
      }
      for _k in 0..blocks[j as usize] {
        out.push_str("#");
        cursor += 1;
      }
      base += blocks[j as usize] + 1;
    }
    while cursor < size {
      out.push_str(".");
      cursor += 1;
    }
    out.push_str("\\n");
    count += 1;
    pivot = n - 1;
    while pivot >= 0 && shift[pivot as usize] == spare {
      pivot -= 1;
    }
    if pivot >= 0 {
      let next = shift[pivot as usize] + 1;
      for p in pivot..n {
        shift[p as usize] = next;
      }
    }
  }
  return format!("{}count {}", out, count);
}`,
};

const puzzles = [
  '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
  '003020600900305001001806400008102900700000008006708200002609500800203009005010300',
].map((text) => [...text].map(Number));
// Independent reference uses a recursive minimum-remaining-values search.
// The four programs below fill zero cells iteratively in row-major order.
function complete(board) {
  let best, options;
  for (const [i, d] of board.entries()) {
    if (d) {
      continue;
    }
    const row = Math.floor(i / 9),
      col = i % 9;
    const used = new Set(
      board.filter(
        (_, k) =>
          Math.floor(k / 9) === row ||
          k % 9 === col ||
          (Math.floor(k / 27) === Math.floor(i / 27) &&
            Math.floor((k % 9) / 3) === Math.floor(col / 3))
      )
    );
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !used.has(n));
    if (!options || digits.length < options.length) {
      best = i;
      options = digits;
    }
  }
  if (!options) {
    return board;
  }
  for (const d of options) {
    const next = board.slice();
    next[best] = d;
    const answer = complete(next);
    if (answer) {
      return answer;
    }
  }
  return null;
}
const sudoku = {
  pageid: 2401,
  revision: 417827,
  name: 'solve',
  inputs: puzzles.map((p) => [p]),
  expected: puzzles.map((p) => complete(p).join('').match(/.{9}/g).join('\n')),
  javascript: `function solve(clues) {
  const board = new Array(81).fill(0);
  const blanks = new Array(81).fill(0);
  let count = 0;
  for (let i = 0; i < 81; i++) {
    board[i] = clues[i];
    if (clues[i] === 0) {
      blanks[count] = i;
      count++;
    }
  }
  let depth = 0;
  while (depth >= 0 && depth < count) {
    const cell = blanks[depth];
    const row = Math.floor(cell / 9);
    const col = cell % 9;
    const corner = Math.floor(row / 3) * 27 + Math.floor(col / 3) * 3;
    let digit = board[cell] + 1;
    let valid = 0;
    while (digit <= 9 && valid === 0) {
      valid = 1;
      for (let j = 0; j < 9; j++) {
        const square = corner + Math.floor(j / 3) * 9 + j % 3;
        if (board[9 * row + j] === digit || board[9 * j + col] === digit || board[square] === digit) {
          valid = 0;
        }
      }
      if (valid === 0) {
        digit++;
      }
    }
    if (digit > 9) {
      board[cell] = 0;
      depth--;
    } else {
      board[cell] = digit;
      depth++;
    }
  }
  if (depth < 0) {
    return "impossible";
  }
  let out = "";
  for (let k = 0; k < 81; k++) {
    if (k > 0 && k % 9 === 0) {
      out += "\\n";
    }
    out = \`\${out}\${board[k]}\`;
  }
  return out;
}`,
  python: `def solve(clues):
    board = [0] * 81
    blanks = [0] * 81
    count = 0
    for i in range(81):
        board[i] = clues[i]
        if clues[i] == 0:
            blanks[count] = i
            count += 1
    depth = 0
    while depth >= 0 and depth < count:
        cell = blanks[depth]
        row = cell // 9
        col = cell % 9
        corner = row // 3 * 27 + col // 3 * 3
        digit = board[cell] + 1
        valid = 0
        while digit <= 9 and valid == 0:
            valid = 1
            for j in range(9):
                square = corner + j // 3 * 9 + j % 3
                if board[9 * row + j] == digit or board[9 * j + col] == digit or board[square] == digit:
                    valid = 0
            if valid == 0:
                digit += 1
        if digit > 9:
            board[cell] = 0
            depth -= 1
        else:
            board[cell] = digit
            depth += 1
    if depth < 0:
        return "impossible"
    out = ""
    for k in range(81):
        if k > 0 and k % 9 == 0:
            out += "\\n"
        out = f"{out}{board[k]}"
    return out`,
  go: `func solve(clues []int) string {
  board := make([]int, 81)
  blanks := make([]int, 81)
  count := 0
  for i := 0; i < 81; i++ {
    board[i] = clues[i]
    if clues[i] == 0 {
      blanks[count] = i
      count++
    }
  }
  depth := 0
  for depth >= 0 && depth < count {
    cell := blanks[depth]
    row := cell / 9
    col := cell % 9
    corner := row / 3 * 27 + col / 3 * 3
    digit := board[cell] + 1
    valid := 0
    for digit <= 9 && valid == 0 {
      valid = 1
      for j := 0; j < 9; j++ {
        square := corner + j / 3 * 9 + j % 3
        if board[9 * row + j] == digit || board[9 * j + col] == digit || board[square] == digit {
          valid = 0
        }
      }
      if valid == 0 {
        digit++
      }
    }
    if digit > 9 {
      board[cell] = 0
      depth--
    } else {
      board[cell] = digit
      depth++
    }
  }
  if depth < 0 {
    return "impossible"
  }
  out := ""
  for k := 0; k < 81; k++ {
    if k > 0 && k % 9 == 0 {
      out += "\\n"
    }
    out = fmt.Sprintf("%v%v", out, board[k])
  }
  return out
}`,
  rust: `fn solve(clues: Vec<i64>) -> String {
  let mut board = vec![0; 81];
  let mut blanks = vec![0; 81];
  let mut count = 0;
  for i in 0..81 {
    board[i as usize] = clues[i as usize];
    if clues[i as usize] == 0 {
      blanks[count as usize] = i;
      count += 1;
    }
  }
  let mut depth = 0;
  while depth >= 0 && depth < count {
    let cell = blanks[depth as usize];
    let row = cell / 9;
    let col = cell % 9;
    let corner = row / 3 * 27 + col / 3 * 3;
    let mut digit = board[cell as usize] + 1;
    let mut valid = 0;
    while digit <= 9 && valid == 0 {
      valid = 1;
      for j in 0..9 {
        let square = corner + j / 3 * 9 + j % 3;
        if board[(9 * row + j) as usize] == digit || board[(9 * j + col) as usize] == digit || board[square as usize] == digit {
          valid = 0;
        }
      }
      if valid == 0 {
        digit += 1;
      }
    }
    if digit > 9 {
      board[cell as usize] = 0;
      depth -= 1;
    } else {
      board[cell as usize] = digit;
      depth += 1;
    }
  }
  if depth < 0 {
    return String::from("impossible");
  }
  let mut out = String::new();
  for k in 0..81 {
    if k > 0 && k % 9 == 0 {
      out.push_str("\\n");
    }
    out = format!("{}{}", out, board[k as usize]);
  }
  return out;
}`,
};
export const gridLines = [grid, nonoblock, sudoku];
