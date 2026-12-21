function jumps() {
  const rows = Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: r + 1 }, (_, c) => (r * (r + 1)) / 2 + c + 1)
  );
  const moves = [];
  for (const [r, row] of rows.entries()) {
    for (const [c, from] of row.entries()) {
      for (const [dr, dc] of [
        [0, 1],
        [0, -1],
        [1, 1],
        [1, 0],
        [-1, -1],
        [-1, 0],
      ]) {
        const to = rows[r + 2 * dr]?.[c + 2 * dc];
        if (to) {
          moves.push([from, rows[r + dr][c + dc], to]);
        }
      }
    }
  }
  return moves;
}
const moves = jumps();
const certificates = [
  [
    1,
    13,
    [
      [4, 1],
      [6, 4],
      [1, 6],
      [7, 2],
      [10, 3],
      [12, 5],
      [13, 6],
      [2, 9],
      [3, 10],
      [15, 6],
      [6, 13],
      [14, 12],
      [11, 13],
    ],
  ],
  [
    7,
    13,
    [
      [2, 7],
      [6, 4],
      [1, 6],
      [7, 2],
      [10, 3],
      [12, 5],
      [13, 6],
      [2, 9],
      [3, 10],
      [15, 6],
      [6, 13],
      [14, 12],
      [11, 13],
    ],
  ],
  [
    2,
    6,
    [
      [7, 2],
      [1, 4],
      [9, 7],
      [3, 8],
      [7, 2],
      [10, 3],
      [12, 5],
      [2, 9],
      [14, 12],
      [11, 13],
      [13, 6],
      [3, 10],
      [15, 6],
    ],
  ],
];
// Replay each solution as a set of occupied holes. A legal jump removes
// the midpoint and moves a peg into a vacant destination two steps away.
function replay([start, goal, path]) {
  const occupied = new Set(Array.from({ length: 15 }, (_, i) => i + 1));
  occupied.delete(start);
  for (const [from, to] of path) {
    const jump = moves.find(([a, , b]) => a === from && b === to);
    if (
      !jump ||
      !occupied.delete(from) ||
      !occupied.delete(jump[1]) ||
      occupied.has(to)
    ) {
      throw new Error('Invalid jump');
    }
    occupied.add(to);
  }
  if (occupied.size !== 1 || !occupied.has(goal)) {
    throw new Error('Invalid final peg');
  }
  return path.map((pair) => pair.join('-')).join(' ');
}
const triangle = {
  pageid: 10359,
  revision: 420896,
  name: 'solve',
  inputs: certificates.map(([start, goal]) => [start, goal, moves.flat()]),
  expected: certificates.map(replay),
  javascript: `function solve(start, goal, moves) {
  const board = new Array(16).fill(0);
  for (let i = 1; i <= 15; i++) {
    board[i] = 1;
  }
  board[start] = 0;
  const steps = new Array(14).fill(0);
  let depth = 0;
  while (depth >= 0 && (depth < 13 || board[goal] === 0)) {
    const j = steps[depth];
    if (depth === 13 || j >= moves.length) {
      depth--;
      if (depth >= 0) {
        const previous = steps[depth];
        board[moves[previous]] = 1;
        board[moves[previous + 1]] = 1;
        board[moves[previous + 2]] = 0;
        steps[depth] += 3;
      }
    } else {
      const a = moves[j];
      const b = moves[j + 1];
      const c = moves[j + 2];
      if (board[a] === 1 && board[b] === 1 && board[c] === 0) {
        board[a] = 0;
        board[b] = 0;
        board[c] = 1;
        depth++;
        steps[depth] = 0;
      } else {
        steps[depth] += 3;
      }
    }
  }
  let out = "";
  for (let k = 0; k < depth; k++) {
    const source = moves[steps[k]];
    const dest = moves[steps[k] + 2];
    if (k > 0) {
      out += " ";
    }
    out = \`\${out}\${source}-\${dest}\`;
  }
  return out;
}`,
  python: `def solve(start, goal, moves):
    board = [0] * 16
    for i in range(1, 16):
        board[i] = 1
    board[start] = 0
    steps = [0] * 14
    depth = 0
    while depth >= 0 and (depth < 13 or board[goal] == 0):
        j = steps[depth]
        if depth == 13 or j >= len(moves):
            depth -= 1
            if depth >= 0:
                previous = steps[depth]
                board[moves[previous]] = 1
                board[moves[previous + 1]] = 1
                board[moves[previous + 2]] = 0
                steps[depth] += 3
        else:
            a = moves[j]
            b = moves[j + 1]
            c = moves[j + 2]
            if board[a] == 1 and board[b] == 1 and board[c] == 0:
                board[a] = 0
                board[b] = 0
                board[c] = 1
                depth += 1
                steps[depth] = 0
            else:
                steps[depth] += 3
    out = ""
    for k in range(depth):
        source = moves[steps[k]]
        dest = moves[steps[k] + 2]
        if k > 0:
            out += " "
        out = f"{out}{source}-{dest}"
    return out`,
  go: `func solve(start int, goal int, moves []int) string {
  board := make([]int, 16)
  for i := 1; i <= 15; i++ {
    board[i] = 1
  }
  board[start] = 0
  steps := make([]int, 14)
  depth := 0
  for depth >= 0 && (depth < 13 || board[goal] == 0) {
    j := steps[depth]
    if depth == 13 || j >= len(moves) {
      depth--
      if depth >= 0 {
        previous := steps[depth]
        board[moves[previous]] = 1
        board[moves[previous + 1]] = 1
        board[moves[previous + 2]] = 0
        steps[depth] += 3
      }
    } else {
      a := moves[j]
      b := moves[j + 1]
      c := moves[j + 2]
      if board[a] == 1 && board[b] == 1 && board[c] == 0 {
        board[a] = 0
        board[b] = 0
        board[c] = 1
        depth++
        steps[depth] = 0
      } else {
        steps[depth] += 3
      }
    }
  }
  out := ""
  for k := 0; k < depth; k++ {
    source := moves[steps[k]]
    dest := moves[steps[k] + 2]
    if k > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v-%v", out, source, dest)
  }
  return out
}`,
  rust: `fn solve(start: i64, goal: i64, moves: Vec<i64>) -> String {
  let mut board = vec![0; 16];
  for i in 1..16 {
    board[i as usize] = 1;
  }
  board[start as usize] = 0;
  let mut steps = vec![0; 14];
  let mut depth = 0;
  while depth >= 0 && (depth < 13 || board[goal as usize] == 0) {
    let j = steps[depth as usize];
    if depth == 13 || j >= moves.len() as i64 {
      depth -= 1;
      if depth >= 0 {
        let previous = steps[depth as usize];
        board[moves[previous as usize] as usize] = 1;
        board[moves[(previous + 1) as usize] as usize] = 1;
        board[moves[(previous + 2) as usize] as usize] = 0;
        steps[depth as usize] += 3;
      }
    } else {
      let a = moves[j as usize];
      let b = moves[(j + 1) as usize];
      let c = moves[(j + 2) as usize];
      if board[a as usize] == 1 && board[b as usize] == 1 && board[c as usize] == 0 {
        board[a as usize] = 0;
        board[b as usize] = 0;
        board[c as usize] = 1;
        depth += 1;
        steps[depth as usize] = 0;
      } else {
        steps[depth as usize] += 3;
      }
    }
  }
  let mut out = String::new();
  for k in 0..depth {
    let source = moves[steps[k as usize] as usize];
    let dest = moves[(steps[k as usize] + 2) as usize];
    if k > 0 {
      out.push_str(" ");
    }
    out = format!("{}{}-{}", out, source, dest);
  }
  return out;
}`,
};
export const triangleJumps = [triangle];
