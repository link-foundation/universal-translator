// Different boards use the same search over legal moves. Two squared
// distances describe each neighborhood (one repeated for single lengths).
// Positive cells are fixed clues, negative cells are holes, and zeroes are
// available. Candidates are ordered by free onward degree then cell index.
// The last ranking tried at each depth lets iterative DFS resume after a
// dead end without copying the board or caching whole candidate sets.
const walk = {
  javascript: `function solve(width, clues, short, long) {
  const size = clues.length;
  const board = new Array(size).fill(0);
  const fixed = new Array(size + 1).fill(0);
  const edges = new Array(size * 8).fill(0);
  const degree = new Array(size).fill(0);
  let cells = 0;
  for (let i = 0; i < size; i++) {
    board[i] = clues[i];
    if (clues[i] >= 0) {
      cells++;
    }
    if (clues[i] > 0) {
      fixed[clues[i]] = i + 1;
    }
    for (let j = 0; j < size; j++) {
      const dx = i % width - j % width;
      const dy = Math.floor(i / width) - Math.floor(j / width);
      const distance = dx * dx + dy * dy;
      if (distance === short || distance === long) {
        edges[i * 8 + degree[i]] = j;
        degree[i]++;
      }
    }
  }
  const last = new Array(size + 2).fill(0);
  const path = new Array(size + 1).fill(0);
  let step = 1;
  while (step > 0 && step <= cells) {
    const prev = path[step - 1];
    let choices = size;
    if (step > 1) {
      choices = degree[prev];
    }
    let best = 10 * size;
    let chosen = size;
    for (let k = 0; k < choices; k++) {
      let pos = k;
      if (step > 1) {
        pos = edges[prev * 8 + k];
      }
      if (fixed[step] === pos + 1 || (fixed[step] === 0 && board[pos] === 0)) {
        let rank = pos + 1;
        for (let p = 0; p < degree[pos]; p++) {
          if (board[edges[pos * 8 + p]] === 0) {
            rank += size;
          }
        }
        if (rank > last[step] && rank < best) {
          best = rank;
          chosen = pos;
        }
      }
    }
    if (chosen === size) {
      step--;
      if (step > 0) {
        board[path[step]] = clues[path[step]];
      }
    } else {
      last[step] = best;
      path[step] = chosen;
      board[chosen] = step;
      step++;
      last[step] = 0;
    }
  }
  if (step === 0) {
    return "impossible";
  }
  let out = "";
  for (let cell = 0; cell < size; cell++) {
    if (cell > 0) {
      if (cell % width === 0) {
        out += "\\n";
      } else {
        out += " ";
      }
    }
    if (board[cell] < 0) {
      out += ".";
    } else {
      out = \`\${out}\${board[cell]}\`;
    }
  }
  return out;
}`,
  python: `def solve(width, clues, short, long):
    size = len(clues)
    board = [0] * size
    fixed = [0] * (size + 1)
    edges = [0] * (size * 8)
    degree = [0] * size
    cells = 0
    for i in range(size):
        board[i] = clues[i]
        if clues[i] >= 0:
            cells += 1
        if clues[i] > 0:
            fixed[clues[i]] = i + 1
        for j in range(size):
            dx = i % width - j % width
            dy = i // width - j // width
            distance = dx * dx + dy * dy
            if distance == short or distance == long:
                edges[i * 8 + degree[i]] = j
                degree[i] += 1
    last = [0] * (size + 2)
    path = [0] * (size + 1)
    step = 1
    while step > 0 and step <= cells:
        prev = path[step - 1]
        choices = size
        if step > 1:
            choices = degree[prev]
        best = 10 * size
        chosen = size
        for k in range(choices):
            pos = k
            if step > 1:
                pos = edges[prev * 8 + k]
            if fixed[step] == pos + 1 or (fixed[step] == 0 and board[pos] == 0):
                rank = pos + 1
                for p in range(degree[pos]):
                    if board[edges[pos * 8 + p]] == 0:
                        rank += size
                if rank > last[step] and rank < best:
                    best = rank
                    chosen = pos
        if chosen == size:
            step -= 1
            if step > 0:
                board[path[step]] = clues[path[step]]
        else:
            last[step] = best
            path[step] = chosen
            board[chosen] = step
            step += 1
            last[step] = 0
    if step == 0:
        return "impossible"
    out = ""
    for cell in range(size):
        if cell > 0:
            if cell % width == 0:
                out += "\\n"
            else:
                out += " "
        if board[cell] < 0:
            out += "."
        else:
            out = f"{out}{board[cell]}"
    return out`,
  go: `func solve(width int, clues []int, short int, long int) string {
  size := len(clues)
  board := make([]int, size)
  fixed := make([]int, size + 1)
  edges := make([]int, size * 8)
  degree := make([]int, size)
  cells := 0
  for i := 0; i < size; i++ {
    board[i] = clues[i]
    if clues[i] >= 0 {
      cells++
    }
    if clues[i] > 0 {
      fixed[clues[i]] = i + 1
    }
    for j := 0; j < size; j++ {
      dx := i % width - j % width
      dy := i / width - j / width
      distance := dx * dx + dy * dy
      if distance == short || distance == long {
        edges[i * 8 + degree[i]] = j
        degree[i]++
      }
    }
  }
  last := make([]int, size + 2)
  path := make([]int, size + 1)
  step := 1
  for step > 0 && step <= cells {
    prev := path[step - 1]
    choices := size
    if step > 1 {
      choices = degree[prev]
    }
    best := 10 * size
    chosen := size
    for k := 0; k < choices; k++ {
      pos := k
      if step > 1 {
        pos = edges[prev * 8 + k]
      }
      if fixed[step] == pos + 1 || (fixed[step] == 0 && board[pos] == 0) {
        rank := pos + 1
        for p := 0; p < degree[pos]; p++ {
          if board[edges[pos * 8 + p]] == 0 {
            rank += size
          }
        }
        if rank > last[step] && rank < best {
          best = rank
          chosen = pos
        }
      }
    }
    if chosen == size {
      step--
      if step > 0 {
        board[path[step]] = clues[path[step]]
      }
    } else {
      last[step] = best
      path[step] = chosen
      board[chosen] = step
      step++
      last[step] = 0
    }
  }
  if step == 0 {
    return "impossible"
  }
  out := ""
  for cell := 0; cell < size; cell++ {
    if cell > 0 {
      if cell % width == 0 {
        out += "\\n"
      } else {
        out += " "
      }
    }
    if board[cell] < 0 {
      out += "."
    } else {
      out = fmt.Sprintf("%v%v", out, board[cell])
    }
  }
  return out
}`,
  rust: `fn solve(width: i64, clues: Vec<i64>, short: i64, long: i64) -> String {
  let size = clues.len() as i64;
  let mut board = vec![0; size as usize];
  let mut fixed = vec![0; (size + 1) as usize];
  let mut edges = vec![0; (size * 8) as usize];
  let mut degree = vec![0; size as usize];
  let mut cells = 0;
  for i in 0..size {
    board[i as usize] = clues[i as usize];
    if clues[i as usize] >= 0 {
      cells += 1;
    }
    if clues[i as usize] > 0 {
      fixed[clues[i as usize] as usize] = i + 1;
    }
    for j in 0..size {
      let dx = i % width - j % width;
      let dy = i / width - j / width;
      let distance = dx * dx + dy * dy;
      if distance == short || distance == long {
        edges[(i * 8 + degree[i as usize]) as usize] = j;
        degree[i as usize] += 1;
      }
    }
  }
  let mut last = vec![0; (size + 2) as usize];
  let mut path = vec![0; (size + 1) as usize];
  let mut step = 1;
  while step > 0 && step <= cells {
    let prev = path[(step - 1) as usize];
    let mut choices = size;
    if step > 1 {
      choices = degree[prev as usize];
    }
    let mut best = 10 * size;
    let mut chosen = size;
    for k in 0..choices {
      let mut pos = k;
      if step > 1 {
        pos = edges[(prev * 8 + k) as usize];
      }
      if fixed[step as usize] == pos + 1 || (fixed[step as usize] == 0 && board[pos as usize] == 0) {
        let mut rank = pos + 1;
        for p in 0..degree[pos as usize] {
          if board[edges[(pos * 8 + p) as usize] as usize] == 0 {
            rank += size;
          }
        }
        if rank > last[step as usize] && rank < best {
          best = rank;
          chosen = pos;
        }
      }
    }
    if chosen == size {
      step -= 1;
      if step > 0 {
        board[path[step as usize] as usize] = clues[path[step as usize] as usize];
      }
    } else {
      last[step as usize] = best;
      path[step as usize] = chosen;
      board[chosen as usize] = step;
      step += 1;
      last[step as usize] = 0;
    }
  }
  if step == 0 {
    return String::from("impossible");
  }
  let mut out = String::new();
  for cell in 0..size {
    if cell > 0 {
      if cell % width == 0 {
        out.push_str("\\n");
      } else {
        out.push_str(" ");
      }
    }
    if board[cell as usize] < 0 {
      out.push_str(".");
    } else {
      out = format!("{}{}", out, board[cell as usize]);
    }
  }
  return out;
}`,
};

// Independently validate the reference tours as certificates. In particular,
// both Numbrix certificates match the published diagrams exactly.
function puzzle(pageid, revision, distances, legal, boards) {
  const inputs = [],
    expected = [];
  for (const [width, clues, solution] of boards) {
    const open = clues.filter((v) => v >= 0).length;
    if (
      clues.length !== solution.length ||
      clues.some((c, i) => c !== 0 && c !== solution[i])
    ) {
      throw Error('Clue or hole mismatch');
    }
    for (let i = 1; i <= open; i++) {
      const cell = solution.indexOf(i);
      if (cell < 0) {
        throw Error('Incomplete path');
      }
      if (i > 1) {
        const last = solution.indexOf(i - 1);
        const delta = [
          Math.abs((cell % width) - (last % width)),
          Math.abs(Math.floor(cell / width) - Math.floor(last / width)),
        ]
          .sort()
          .join('');
        if (!legal.includes(delta)) {
          throw Error(`Illegal step on ${pageid}`);
        }
      }
    }
    inputs.push([width, clues, ...distances]);
    expected.push(
      solution
        .map(
          (value, i) =>
            (i === 0 ? '' : i % width ? ' ' : '\n') + (value < 0 ? '.' : value)
        )
        .join('')
    );
  }
  return { pageid, revision, name: 'solve', inputs, expected, ...walk };
}
const numbrix = puzzle(
  10175,
  417636,
  [1, 1],
  ['01'],
  [
    [
      9,
      [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 46, 45, 0, 55, 74, 0, 0, 0, 38, 0, 0,
        43, 0, 0, 78, 0, 0, 35, 0, 0, 0, 0, 0, 71, 0, 0, 0, 33, 0, 0, 0, 59, 0,
        0, 0, 17, 0, 0, 0, 0, 0, 67, 0, 0, 18, 0, 0, 11, 0, 0, 64, 0, 0, 0, 24,
        21, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
      [
        49, 50, 51, 52, 53, 54, 75, 76, 81, 48, 47, 46, 45, 44, 55, 74, 77, 80,
        37, 38, 39, 40, 43, 56, 73, 78, 79, 36, 35, 34, 41, 42, 57, 72, 71, 70,
        31, 32, 33, 14, 13, 58, 59, 68, 69, 30, 17, 16, 15, 12, 61, 60, 67, 66,
        29, 18, 19, 20, 11, 62, 63, 64, 65, 28, 25, 24, 21, 10, 1, 2, 3, 4, 27,
        26, 23, 22, 9, 8, 7, 6, 5,
      ],
    ],
    [
      9,
      [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 11, 12, 15, 18, 21, 62, 61, 0, 0, 6, 0, 0,
        0, 0, 0, 60, 0, 0, 33, 0, 0, 0, 0, 0, 57, 0, 0, 32, 0, 0, 0, 0, 0, 56,
        0, 0, 37, 0, 1, 0, 0, 0, 73, 0, 0, 38, 0, 0, 0, 0, 0, 72, 0, 0, 43, 44,
        47, 48, 51, 76, 77, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
      [
        9, 10, 13, 14, 19, 20, 63, 64, 65, 8, 11, 12, 15, 18, 21, 62, 61, 66, 7,
        6, 5, 16, 17, 22, 59, 60, 67, 34, 33, 4, 3, 24, 23, 58, 57, 68, 35, 32,
        31, 2, 25, 54, 55, 56, 69, 36, 37, 30, 1, 26, 53, 74, 73, 70, 39, 38,
        29, 28, 27, 52, 75, 72, 71, 40, 43, 44, 47, 48, 51, 76, 77, 78, 41, 42,
        45, 46, 49, 50, 81, 80, 79,
      ],
    ],
    [3, [1, 0, 3, 6, 0, 4], [1, 2, 3, 6, 5, 4]],
  ]
);
const hidato = puzzle(
  8353,
  417633,
  [1, 2],
  ['01', '11'],
  [
    [
      8,
      [
        0, 33, 35, 0, 0, -1, -1, -1, 0, 0, 24, 22, 0, -1, -1, -1, 0, 0, 0, 21,
        0, 0, -1, -1, 0, 26, 0, 13, 40, 11, -1, -1, 27, 0, 0, 0, 9, 0, 1, -1,
        -1, -1, 0, 0, 18, 0, 0, -1, -1, -1, -1, -1, 0, 7, 0, 0, -1, -1, -1, -1,
        -1, -1, 5, 0,
      ],
      [
        32, 33, 35, 36, 37, -1, -1, -1, 31, 34, 24, 22, 38, -1, -1, -1, 30, 25,
        23, 21, 12, 39, -1, -1, 29, 26, 20, 13, 40, 11, -1, -1, 27, 28, 14, 19,
        9, 10, 1, -1, -1, -1, 15, 16, 18, 8, 2, -1, -1, -1, -1, -1, 17, 7, 6, 3,
        -1, -1, -1, -1, -1, -1, 5, 4,
      ],
    ],
    [2, [1, -1, 0, 3], [1, -1, 2, 3]],
  ]
);
const hopido = puzzle(
  10176,
  419957,
  [8, 9],
  ['03', '22'],
  [
    [
      7,
      [
        -1, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 0,
        0, 0, 0, 0, -1, -1, -1, 0, 0, 0, -1, -1, -1, -1, -1, 0, -1, -1, -1,
      ],
      [
        -1, 19, 10, -1, 18, 21, -1, 1, 4, 7, 25, 3, 6, 26, 9, 12, 15, 20, 11,
        14, 17, -1, 24, 2, 5, 27, 22, -1, -1, -1, 8, 13, 16, -1, -1, -1, -1, -1,
        23, -1, -1, -1,
      ],
    ],
    [4, [0, -1, -1, 0], [1, -1, -1, 2]],
  ]
);
const knight = puzzle(
  7183,
  419732,
  [5, 5],
  ['12'],
  [
    [
      8,
      [
        1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
      [
        1, 16, 31, 40, 3, 18, 21, 56, 30, 39, 2, 17, 42, 55, 4, 19, 15, 32, 41,
        46, 53, 20, 57, 22, 38, 29, 48, 43, 58, 45, 54, 5, 33, 14, 37, 52, 47,
        60, 23, 62, 28, 49, 34, 59, 44, 63, 6, 9, 13, 36, 51, 26, 11, 8, 61, 24,
        50, 27, 12, 35, 64, 25, 10, 7,
      ],
    ],
    [
      8,
      [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
      ],
      [
        7, 46, 9, 36, 5, 40, 19, 38, 10, 35, 6, 55, 20, 37, 4, 41, 47, 8, 45,
        58, 43, 54, 39, 18, 34, 11, 62, 53, 56, 21, 42, 3, 61, 48, 57, 44, 59,
        52, 17, 22, 12, 33, 60, 63, 30, 25, 2, 27, 49, 64, 31, 14, 51, 28, 23,
        16, 32, 13, 50, 29, 24, 15, 26, 1,
      ],
    ],
  ]
);
const holy = puzzle(
  10179,
  417634,
  [5, 5],
  ['12'],
  [
    [
      8,
      [
        -1, 0, 0, 0, -1, -1, -1, -1, -1, 0, -1, 0, 0, -1, -1, -1, -1, 0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, -1, -1, 0, -1, 0, 0, -1, 0, -1, -1, 0, 0, 0, 1, 0,
        0, 0, 0, 0, 0, -1, -1, -1, 0, 0, -1, 0, -1, -1, -1, -1, -1, 0, 0, 0, -1,
        -1,
      ],
      [
        -1, 27, 6, 29, -1, -1, -1, -1, -1, 30, -1, 26, 7, -1, -1, -1, -1, 5, 28,
        19, 34, 25, 8, 17, 31, 2, 33, -1, -1, 18, -1, 24, 4, -1, 20, -1, -1, 35,
        16, 9, 1, 32, 3, 36, 13, 10, 23, -1, -1, -1, 12, 21, -1, 15, -1, -1, -1,
        -1, -1, 14, 11, 22, -1, -1,
      ],
    ],
    [3, [1, -1, -1, -1, -1, 0, -1, -1, -1], [1, -1, -1, -1, -1, 2, -1, -1, -1]],
  ]
);
export const boardWalks = [numbrix, hidato, hopido, knight, holy];
