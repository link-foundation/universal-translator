// A set of black cells and vector turns checks the flat arrays and
// compass-index updates. Start facing north.
function trace([n]) {
  let x = Math.floor(n / 2),
    y = x,
    dx = 0,
    dy = -1;
  const dark = new Set();
  while (x >= 0 && x < n && y >= 0 && y < n) {
    const key = [x, y].join();
    if (dark.delete(key)) {
      [dx, dy] = [dy, -dx];
    } else {
      dark.add(key);
      [dx, dy] = [-dy, dx];
    }
    x += dx;
    y += dy;
  }
  return Array.from({ length: n }, (_, j) =>
    Array.from({ length: n }, (_, i) =>
      dark.has([i, j].join()) ? '#' : '.'
    ).join('')
  ).join('\n');
}
const boards = [[100], [1], [6], [11]];
const ant = {
  pageid: 7984,
  revision: 419686,
  name: 'ant',
  inputs: boards,
  expected: boards.map(trace),
  javascript: `function ant(n) {
  const cells = new Array(n * n).fill(0);
  const dx = [0, 1, 0, -1];
  const dy = [-1, 0, 1, 0];
  let x = Math.floor(n / 2);
  let y = x;
  let direction = 0;
  while (x >= 0 && x < n && y >= 0 && y < n) {
    const cell = n * y + x;
    direction = (direction + 1 + 2 * cells[cell]) % 4;
    cells[cell] = 1 - cells[cell];
    x += dx[direction];
    y += dy[direction];
  }
  let out = "";
  for (let i = 0; i < n * n; i++) {
    if (i > 0 && i % n === 0) {
      out += "\\n";
    }
    if (cells[i] === 1) {
      out += "#";
    } else {
      out += ".";
    }
  }
  return out;
}`,
  python: `def ant(n):
    cells = [0] * (n * n)
    dx = [0, 1, 0, -1]
    dy = [-1, 0, 1, 0]
    x = n // 2
    y = x
    direction = 0
    while x >= 0 and x < n and y >= 0 and y < n:
        cell = n * y + x
        direction = (direction + 1 + 2 * cells[cell]) % 4
        cells[cell] = 1 - cells[cell]
        x += dx[direction]
        y += dy[direction]
    out = ""
    for i in range(n * n):
        if i > 0 and i % n == 0:
            out += "\\n"
        if cells[i] == 1:
            out += "#"
        else:
            out += "."
    return out`,
  go: `func ant(n int) string {
  cells := make([]int, n * n)
  dx := []int{0, 1, 0, -1}
  dy := []int{-1, 0, 1, 0}
  x := n / 2
  y := x
  direction := 0
  for x >= 0 && x < n && y >= 0 && y < n {
    cell := n * y + x
    direction = (direction + 1 + 2 * cells[cell]) % 4
    cells[cell] = 1 - cells[cell]
    x += dx[direction]
    y += dy[direction]
  }
  out := ""
  for i := 0; i < n * n; i++ {
    if i > 0 && i % n == 0 {
      out += "\\n"
    }
    if cells[i] == 1 {
      out += "#"
    } else {
      out += "."
    }
  }
  return out
}`,
  rust: `fn ant(n: i64) -> String {
  let mut cells = vec![0; (n * n) as usize];
  let dx = vec![0, 1, 0, -1];
  let dy = vec![-1, 0, 1, 0];
  let mut x = n / 2;
  let mut y = x;
  let mut direction = 0;
  while x >= 0 && x < n && y >= 0 && y < n {
    let cell = n * y + x;
    direction = (direction + 1 + 2 * cells[cell as usize]) % 4;
    cells[cell as usize] = 1 - cells[cell as usize];
    x += dx[direction as usize];
    y += dy[direction as usize];
  }
  let mut out = String::new();
  for i in 0..n * n {
    if i > 0 && i % n == 0 {
      out.push_str("\\n");
    }
    if cells[i as usize] == 1 {
      out.push_str("#");
    } else {
      out.push_str(".");
    }
  }
  return out;
}`,
};
export const gridWalkers = [ant];
