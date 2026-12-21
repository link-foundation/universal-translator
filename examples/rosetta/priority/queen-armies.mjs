// The programs enumerate white placements in row-major order, pruning
// branches that leave too few safe black cells. Check their expected
// boards independently by tracing every ray from each white queen.
const cases = [
  [5, 4],
  [8, 9],
  [3, 1],
  [2, 1],
];
const boards = [
  [
    [0, 2, 10, 12],
    [9, 19, 21, 23],
  ],
  [
    [0, 1, 2, 8, 9, 10, 11, 40, 41],
    [21, 22, 23, 30, 31, 39, 52, 60, 61],
  ],
  [[0], [5]],
  null,
];
const inside = (x, y, n) => x >= 0 && y >= 0 && x < n && y < n;
function board([n, m], i) {
  if (!boards[i]) {
    return 'impossible';
  }
  const [white, black] = boards[i];
  const cells = Array(n * n).fill('.');
  for (const w of white) {
    cells[w] = 'W';
  }
  for (const b of black) {
    cells[b] = 'B';
  }
  for (const q of ['W', 'B']) {
    if (cells.filter((c) => c === q).length !== m) {
      throw new Error('Wrong army size');
    }
  }
  for (const w of white) {
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        if (!dx && !dy) {
          continue;
        }
        for (
          let x = (w % n) + dx, y = Math.floor(w / n) + dy;
          inside(x, y, n);
          x += dx, y += dy
        ) {
          if (cells[y * n + x] === 'B') {
            throw new Error('Opposed queens attack');
          }
        }
      }
    }
  }
  return Array.from({ length: n }, (_, k) =>
    cells.slice(n * k, n * k + n).join('')
  ).join('\n');
}
const armies = {
  pageid: 12290,
  revision: 417527,
  name: 'arrange',
  inputs: cases,
  expected: cases.map(board),
  javascript: `function arrange(n, m) {
  const size = n * n;
  const blocked = new Array((m + 1) * size).fill(0);
  const queen = new Array(m).fill(0);
  let depth = 0;
  let next = 0;
  while (depth >= 0 && depth < m) {
    if (next >= size) {
      depth--;
      if (depth >= 0) next = queen[depth] + 1;
    } else {
      const row = Math.floor(next / n);
      const col = next % n;
      let free = 0;
      for (let b = 0; b < size; b++) {
        const y = Math.floor(b / n) - row;
        const x = b % n - col;
        let taken = blocked[depth * size + b];
        if (x === 0 || y === 0 || x === y || x === -y) taken = 1;
        blocked[(depth + 1) * size + b] = taken;
        free += 1 - taken;
      }
      if (free >= m) {
        queen[depth] = next;
        depth++;
      }
      next++;
    }
  }
  if (depth < 0) return "impossible";
  let out = "";
  let black = 0;
  let white = 0;
  for (let i = 0; i < size; i++) {
    if (i > 0 && i % n === 0) out += "\\n";
    if (white < m && i === queen[white]) {
      out += "W";
      white++;
    } else if (black < m && blocked[m * size + i] === 0) {
      out += "B";
      black++;
    } else out += ".";
  }
  return out;
}`,
  python: `def arrange(n, m):
    size = n * n
    blocked = [0] * ((m + 1) * size)
    queen = [0] * m
    depth = 0
    candidate = 0
    while depth >= 0 and depth < m:
        if candidate >= size:
            depth -= 1
            if depth >= 0:
                candidate = queen[depth] + 1
        else:
            row = candidate // n
            col = candidate % n
            free = 0
            for b in range(size):
                y = b // n - row
                x = b % n - col
                taken = blocked[depth * size + b]
                if x == 0 or y == 0 or x == y or x == -y:
                    taken = 1
                blocked[(depth + 1) * size + b] = taken
                free += 1 - taken
            if free >= m:
                queen[depth] = candidate
                depth += 1
            candidate += 1
    if depth < 0:
        return "impossible"
    out = ""
    black = 0
    white = 0
    for i in range(size):
        if i > 0 and i % n == 0:
            out += "\\n"
        if white < m and i == queen[white]:
            out += "W"
            white += 1
        elif black < m and blocked[m * size + i] == 0:
            out += "B"
            black += 1
        else:
            out += "."
    return out`,
  go: `func arrange(n int, m int) string {
  size := n * n
  blocked := make([]int, (m + 1) * size)
  queen := make([]int, m)
  depth := 0
  next := 0
  for depth >= 0 && depth < m {
    if next >= size {
      depth--
      if depth >= 0 { next = queen[depth] + 1 }
    } else {
      row := next / n
      col := next % n
      free := 0
      for b := 0; b < size; b++ {
        y := b / n - row
        x := b % n - col
        taken := blocked[depth * size + b]
        if x == 0 || y == 0 || x == y || x == -y { taken = 1 }
        blocked[(depth + 1) * size + b] = taken
        free += 1 - taken
      }
      if free >= m {
        queen[depth] = next
        depth++
      }
      next++
    }
  }
  if depth < 0 { return "impossible" }
  out := ""
  black := 0
  white := 0
  for i := 0; i < size; i++ {
    if i > 0 && i % n == 0 { out += "\\n" }
    if white < m && i == queen[white] {
      out += "W"
      white++
    } else if black < m && blocked[m * size + i] == 0 {
      out += "B"
      black++
    } else { out += "." }
  }
  return out
}`,
  rust: `fn arrange(n: i64, m: i64) -> String {
  let size = n * n;
  let mut blocked = vec![0; ((m + 1) * size) as usize];
  let mut queen = vec![0; m as usize];
  let mut depth = 0;
  let mut next = 0;
  while depth >= 0 && depth < m {
    if next >= size {
      depth -= 1;
      if depth >= 0 { next = queen[depth as usize] + 1; }
    } else {
      let row = next / n;
      let col = next % n;
      let mut free = 0;
      for b in 0..size {
        let y = b / n - row;
        let x = b % n - col;
        let mut taken = blocked[(depth * size + b) as usize];
        if x == 0 || y == 0 || x == y || x == -y { taken = 1; }
        blocked[((depth + 1) * size + b) as usize] = taken;
        free += 1 - taken;
      }
      if free >= m {
        queen[depth as usize] = next;
        depth += 1;
      }
      next += 1;
    }
  }
  if depth < 0 { return String::from("impossible"); }
  let mut out = String::new();
  let mut black = 0;
  let mut white = 0;
  for i in 0..size {
    if i > 0 && i % n == 0 { out.push_str("\\n"); }
    if white < m && i == queen[white as usize] {
      out.push_str("W");
      white += 1;
    } else if black < m && blocked[(m * size + i) as usize] == 0 {
      out.push_str("B");
      black += 1;
    } else { out.push_str("."); }
  }
  out
}`,
};
export const queenArmies = [armies];
