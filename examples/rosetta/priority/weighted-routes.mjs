import { puzzle } from './tile-routes.mjs';
// Seeded for reproducible random starting cells and neighbor choices.
// The reference recursively carves corridors. Native programs retain
// the traversal stack explicitly and render the maze in ASCII.
const examples = [
  [4, 3, 7],
  [5, 4, 43],
  [1, 1, 1],
  [1, 5, 8],
];
function carve([cols, rows, seed]) {
  const width = cols * 2 + 1;
  const cells = Array.from({ length: rows * 2 + 1 }, () =>
    Array(width).fill('#')
  );
  const moves = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  let state = seed;
  function pick(n) {
    state = (state * 25173 + 13849) % 65536;
    return Math.floor((state * n) / 65536);
  }
  function visit(y, x) {
    cells[y][x] = ' ';
    const first = pick(4);
    for (let i = 0; i < 4; i++) {
      const [dy, dx] = moves[(first + i) % 4];
      if (cells[y + dy * 2]?.[x + dx * 2] === '#') {
        cells[y + dy][x + dx] = ' ';
        visit(y + dy * 2, x + dx * 2);
      }
    }
  }
  const start = pick(rows * cols);
  visit(2 * Math.floor(start / cols) + 1, 2 * (start % cols) + 1);
  return cells.map((row) => row.join('')).join('\n');
}
const mazes = {
  pageid: 6441,
  revision: 420408,
  name: 'maze',
  inputs: examples,
  expected: examples.map(carve),
  javascript: `function maze(cols, rows, seed) {
  const width = cols * 2 + 1;
  const size = width * (rows * 2 + 1);
  const cells = new Array(size).fill(0);
  const trail = new Array(size).fill(0);
  const first = new Array(size).fill(0);
  const tried = new Array(size).fill(0);
  let state = (seed * 25173 + 13849) % 65536;
  const start = Math.floor(state * rows * cols / 65536);
  trail[0] = (2 * Math.floor(start / cols) + 1) * width + 2 * (start % cols) + 1;
  let depth = 0;
  while (depth >= 0) {
    const cell = trail[depth];
    if (tried[depth] === 0) {
      cells[cell] = 1;
      state = (state * 25173 + 13849) % 65536;
      first[depth] = Math.floor(state / 16384);
    }
    if (tried[depth] === 4) {
      depth--;
    } else {
      const direction = (first[depth] + tried[depth]) % 4;
      tried[depth]++;
      let delta = 1;
      if (direction === 1) {
        delta = width;
      } else if (direction === 2) {
        delta = -1;
      } else if (direction === 3) {
        delta = -width;
      }
      const wall = cell + delta;
      const next = wall + delta;
      if (wall % width > 0 && wall % width < width - 1 && next >= 0 && next < size && cells[next] === 0) {
        cells[wall] = 1;
        depth++;
        trail[depth] = next;
        tried[depth] = 0;
      }
    }
  }
  let out = "";
  for (let i = 0; i < size; i++) {
    if (i > 0 && i % width === 0) {
      out += "\\n";
    }
    if (cells[i] === 0) {
      out += "#";
    } else {
      out += " ";
    }
  }
  return out;
}`,
  python: `def maze(cols, rows, seed):
    width = cols * 2 + 1
    size = width * (rows * 2 + 1)
    cells = [0] * size
    trail = [0] * size
    first = [0] * size
    tried = [0] * size
    state = (seed * 25173 + 13849) % 65536
    start = state * rows * cols // 65536
    trail[0] = (2 * (start // cols) + 1) * width + 2 * (start % cols) + 1
    depth = 0
    while depth >= 0:
        cell = trail[depth]
        if tried[depth] == 0:
            cells[cell] = 1
            state = (state * 25173 + 13849) % 65536
            first[depth] = state // 16384
        if tried[depth] == 4:
            depth -= 1
        else:
            direction = (first[depth] + tried[depth]) % 4
            tried[depth] += 1
            delta = 1
            if direction == 1:
                delta = width
            elif direction == 2:
                delta = -1
            elif direction == 3:
                delta = -width
            wall = cell + delta
            following = wall + delta
            if wall % width > 0 and wall % width < width - 1 and following >= 0 and following < size and cells[following] == 0:
                cells[wall] = 1
                depth += 1
                trail[depth] = following
                tried[depth] = 0
    out = ""
    for i in range(size):
        if i > 0 and i % width == 0:
            out += "\\n"
        if cells[i] == 0:
            out += "#"
        else:
            out += " "
    return out`,
  go: `func maze(cols int, rows int, seed int) string {
  width := cols * 2 + 1
  size := width * (rows * 2 + 1)
  cells := make([]int, size)
  trail := make([]int, size)
  first := make([]int, size)
  tried := make([]int, size)
  state := (seed * 25173 + 13849) % 65536
  start := state * rows * cols / 65536
  trail[0] = (2 * (start / cols) + 1) * width + 2 * (start % cols) + 1
  depth := 0
  for depth >= 0 {
    cell := trail[depth]
    if tried[depth] == 0 {
      cells[cell] = 1
      state = (state * 25173 + 13849) % 65536
      first[depth] = state / 16384
    }
    if tried[depth] == 4 {
      depth--
    } else {
      direction := (first[depth] + tried[depth]) % 4
      tried[depth]++
      delta := 1
      if direction == 1 {
        delta = width
      } else if direction == 2 {
        delta = -1
      } else if direction == 3 {
        delta = -width
      }
      wall := cell + delta
      next := wall + delta
      if wall % width > 0 && wall % width < width - 1 && next >= 0 && next < size && cells[next] == 0 {
        cells[wall] = 1
        depth++
        trail[depth] = next
        tried[depth] = 0
      }
    }
  }
  out := ""
  for i := 0; i < size; i++ {
    if i > 0 && i % width == 0 {
      out += "\\n"
    }
    if cells[i] == 0 {
      out += "#"
    } else {
      out += " "
    }
  }
  return out
}`,
  rust: `fn maze(cols: i64, rows: i64, seed: i64) -> String {
  let width = cols * 2 + 1;
  let size = width * (rows * 2 + 1);
  let mut cells = vec![0; size as usize];
  let mut trail = vec![0; size as usize];
  let mut first = vec![0; size as usize];
  let mut tried = vec![0; size as usize];
  let mut state = (seed * 25173 + 13849) % 65536;
  let start = state * rows * cols / 65536;
  trail[0] = (2 * (start / cols) + 1) * width + 2 * (start % cols) + 1;
  let mut depth = 0;
  while depth >= 0 {
    let cell = trail[depth as usize];
    if tried[depth as usize] == 0 {
      cells[cell as usize] = 1;
      state = (state * 25173 + 13849) % 65536;
      first[depth as usize] = state / 16384;
    }
    if tried[depth as usize] == 4 {
      depth -= 1;
    } else {
      let direction = (first[depth as usize] + tried[depth as usize]) % 4;
      tried[depth as usize] += 1;
      let mut delta = 1;
      if direction == 1 {
        delta = width;
      } else if direction == 2 {
        delta = -1;
      } else if direction == 3 {
        delta = -width;
      }
      let wall = cell + delta;
      let next = wall + delta;
      if wall % width > 0 && wall % width < width - 1 && next >= 0 && next < size && cells[next as usize] == 0 {
        cells[wall as usize] = 1;
        depth += 1;
        trail[depth as usize] = next;
        tried[depth as usize] = 0;
      }
    }
  }
  let mut out = String::new();
  for i in 0..size {
    if i > 0 && i % width == 0 {
      out.push_str("\\n");
    }
    if cells[i as usize] == 0 {
      out.push_str("#");
    } else {
      out.push_str(" ");
    }
  }
  return out;
}`,
};

// Cost zero means an impassable wall. Positive costs are paid on entry,
// including entry to any expensive barrier. Use Chebyshev distance as an
// admissible heuristic. Settle all ties at the optimal cost before using
// the lowest-index optimal predecessor to display a deterministic path.
const search = {
  javascript: `function route(width, cost, start, goal, moves) {
  const size = cost.length;
  const dist = new Array(size).fill(0);
  const closed = new Array(size).fill(0);
  const estimate = new Array(size).fill(0);
  for (let i = 0; i < size; i++) {
    dist[i] = 1000000000;
    const dx = i % width - goal % width;
    const dy = Math.floor(i / width) - Math.floor(goal / width);
    let h = dx;
    if (h < 0) {
      h = -h;
    }
    if (dy > h) {
      h = dy;
    }
    if (-dy > h) {
      h = -dy;
    }
    estimate[i] = h;
  }
  dist[start] = 0;
  let active = 1;
  while (active === 1) {
    let best = 1000000000;
    let node = size;
    for (let j = 0; j < size; j++) {
      if (closed[j] === 0 && dist[j] + estimate[j] < best) {
        best = dist[j] + estimate[j];
        node = j;
      }
    }
    if (node === size || best > dist[goal]) {
      active = 0;
    } else {
      closed[node] = 1;
      for (let k = 0; k < size; k++) {
        const x = node % width - k % width;
        const y = Math.floor(node / width) - Math.floor(k / width);
        if (x * x + y * y <= moves && cost[k] > 0 && dist[node] + cost[k] < dist[k]) {
          dist[k] = dist[node] + cost[k];
        }
      }
    }
  }
  if (closed[goal] === 0) {
    return "unreachable";
  }
  let pos = goal;
  let out = \`cost \${dist[goal]}\`;
  let finished = 0;
  while (finished === 0) {
    const row = Math.floor(pos / width);
    const col = pos % width;
    out = \`(\${row},\${col}) \${out}\`;
    if (pos === start) {
      finished = 1;
    } else {
      let prev = size;
      for (let p = 0; p < size; p++) {
        const a = row - Math.floor(p / width);
        const b = col - p % width;
        if (p < prev && a * a + b * b <= moves && dist[p] + cost[pos] === dist[pos]) {
          prev = p;
        }
      }
      pos = prev;
    }
  }
  return out;
}`,
  python: `def route(width, cost, start, goal, moves):
    size = len(cost)
    dist = [0] * size
    closed = [0] * size
    estimate = [0] * size
    for i in range(size):
        dist[i] = 1000000000
        dx = i % width - goal % width
        dy = i // width - goal // width
        h = dx
        if h < 0:
            h = -h
        if dy > h:
            h = dy
        if -dy > h:
            h = -dy
        estimate[i] = h
    dist[start] = 0
    active = 1
    while active == 1:
        best = 1000000000
        node = size
        for j in range(size):
            if closed[j] == 0 and dist[j] + estimate[j] < best:
                best = dist[j] + estimate[j]
                node = j
        if node == size or best > dist[goal]:
            active = 0
        else:
            closed[node] = 1
            for k in range(size):
                x = node % width - k % width
                y = node // width - k // width
                if x * x + y * y <= moves and cost[k] > 0 and dist[node] + cost[k] < dist[k]:
                    dist[k] = dist[node] + cost[k]
    if closed[goal] == 0:
        return "unreachable"
    pos = goal
    out = f"cost {dist[goal]}"
    finished = 0
    while finished == 0:
        row = pos // width
        col = pos % width
        out = f"({row},{col}) {out}"
        if pos == start:
            finished = 1
        else:
            prev = size
            for p in range(size):
                a = row - p // width
                b = col - p % width
                if p < prev and a * a + b * b <= moves and dist[p] + cost[pos] == dist[pos]:
                    prev = p
            pos = prev
    return out`,
  go: `func route(width int, cost []int, start int, goal int, moves int) string {
  size := len(cost)
  dist := make([]int, size)
  closed := make([]int, size)
  estimate := make([]int, size)
  for i := 0; i < size; i++ {
    dist[i] = 1000000000
    dx := i % width - goal % width
    dy := i / width - goal / width
    h := dx
    if h < 0 {
      h = -h
    }
    if dy > h {
      h = dy
    }
    if -dy > h {
      h = -dy
    }
    estimate[i] = h
  }
  dist[start] = 0
  active := 1
  for active == 1 {
    best := 1000000000
    node := size
    for j := 0; j < size; j++ {
      if closed[j] == 0 && dist[j] + estimate[j] < best {
        best = dist[j] + estimate[j]
        node = j
      }
    }
    if node == size || best > dist[goal] {
      active = 0
    } else {
      closed[node] = 1
      for k := 0; k < size; k++ {
        x := node % width - k % width
        y := node / width - k / width
        if x * x + y * y <= moves && cost[k] > 0 && dist[node] + cost[k] < dist[k] {
          dist[k] = dist[node] + cost[k]
        }
      }
    }
  }
  if closed[goal] == 0 {
    return "unreachable"
  }
  pos := goal
  out := fmt.Sprintf("cost %v", dist[goal])
  finished := 0
  for finished == 0 {
    row := pos / width
    col := pos % width
    out = fmt.Sprintf("(%v,%v) %v", row, col, out)
    if pos == start {
      finished = 1
    } else {
      prev := size
      for p := 0; p < size; p++ {
        a := row - p / width
        b := col - p % width
        if p < prev && a * a + b * b <= moves && dist[p] + cost[pos] == dist[pos] {
          prev = p
        }
      }
      pos = prev
    }
  }
  return out
}`,
  rust: `fn route(width: i64, cost: Vec<i64>, start: i64, goal: i64, moves: i64) -> String {
  let size = cost.len() as i64;
  let mut dist = vec![0; size as usize];
  let mut closed = vec![0; size as usize];
  let mut estimate = vec![0; size as usize];
  for i in 0..size {
    dist[i as usize] = 1000000000;
    let dx = i % width - goal % width;
    let dy = i / width - goal / width;
    let mut h = dx;
    if h < 0 {
      h = -h;
    }
    if dy > h {
      h = dy;
    }
    if -dy > h {
      h = -dy;
    }
    estimate[i as usize] = h;
  }
  dist[start as usize] = 0;
  let mut active = 1;
  while active == 1 {
    let mut best = 1000000000;
    let mut node = size;
    for j in 0..size {
      if closed[j as usize] == 0 && dist[j as usize] + estimate[j as usize] < best {
        best = dist[j as usize] + estimate[j as usize];
        node = j;
      }
    }
    if node == size || best > dist[goal as usize] {
      active = 0;
    } else {
      closed[node as usize] = 1;
      for k in 0..size {
        let x = node % width - k % width;
        let y = node / width - k / width;
        if x * x + y * y <= moves && cost[k as usize] > 0 && dist[node as usize] + cost[k as usize] < dist[k as usize] {
          dist[k as usize] = dist[node as usize] + cost[k as usize];
        }
      }
    }
  }
  if closed[goal as usize] == 0 {
    return String::from("unreachable");
  }
  let mut pos = goal;
  let mut out = format!("cost {}", dist[goal as usize]);
  let mut finished = 0;
  while finished == 0 {
    let row = pos / width;
    let col = pos % width;
    out = format!("({},{}) {}", row, col, out);
    if pos == start {
      finished = 1;
    } else {
      let mut prev = size;
      for p in 0..size {
        let a = row - p / width;
        let b = col - p % width;
        if p < prev && a * a + b * b <= moves && dist[p as usize] + cost[pos as usize] == dist[pos as usize] {
          prev = p;
        }
      }
      pos = prev;
    }
  }
  return out;
}`,
};
// Independent Bellman-Ford oracle over explicit neighboring cells.
function shortest([width, cost, start, goal, moves]) {
  const dist = cost.map(() => Infinity),
    parent = cost.map(() => Infinity);
  dist[start] = 0;
  const edges = cost.flatMap((_, i) =>
    [-1, 0, 1].flatMap((dy) =>
      [-1, 0, 1].flatMap((dx) => {
        const x = (i % width) + dx,
          j = i + dy * width + dx;
        if (
          x < 0 ||
          x >= width ||
          !cost[j] ||
          (!dx && !dy) ||
          (moves === 1 && dx && dy)
        ) {
          return [];
        }
        return [[i, j]];
      })
    )
  );
  for (let pass = 0; pass < cost.length; pass++) {
    let changed = false;
    for (const [a, b] of edges) {
      const candidate = dist[a] + cost[b];
      if (candidate < dist[b] || (candidate === dist[b] && a < parent[b])) {
        changed = true;
        dist[b] = candidate;
        parent[b] = a;
      }
    }
    if (!changed) {
      break;
    }
  }
  if (!Number.isFinite(dist[goal])) {
    return 'unreachable';
  }
  const path = [];
  for (let p = goal; p !== Infinity; p = parent[p]) {
    path.unshift(`(${Math.floor(p / width)},${p % width})`);
  }
  return `${path.join(' ')} cost ${dist[goal]}`;
}
const paths = examples.map((params) => {
  const width = params[0] * 2 + 1;
  const cells = Array.from(carve(params).replaceAll('\n', ''), (c) =>
    Number(c === ' ')
  );
  return [width, cells, width + 1, cells.length - width - 2, 1];
});
const mazePaths = {
  pageid: 6449,
  revision: 419346,
  name: 'route',
  inputs: paths,
  expected: paths.map(shortest),
  ...search,
};
const prices = Array(64).fill(1);
for (const [r, c] of [
  [2, 4],
  [2, 5],
  [2, 6],
  [3, 6],
  [4, 6],
  [5, 6],
  [5, 5],
  [5, 4],
  [5, 3],
  [5, 2],
  [4, 2],
  [3, 2],
]) {
  prices[8 * r + c] = 100;
}
const queries = [
  [8, prices, 0, 63, 2],
  [8, prices, 20, 45, 2],
  [8, prices, 63, 0, 2],
  [3, [1, 0, 1], 0, 2, 2],
  [3, [1, 100, 1], 0, 2, 2],
];
const astar = {
  pageid: 11535,
  revision: 420231,
  name: 'route',
  callees: [...queries.map(() => 'route'), ...puzzle.inputs.map(() => 'solve')],
  inputs: [...queries, ...puzzle.inputs],
  expected: [...queries.map(shortest), ...puzzle.expected],
  ...Object.fromEntries(
    Object.entries(search).map(([id, body]) => [id, `${body}\n\n${puzzle[id]}`])
  ),
};
export const weightedRoutes = [mazes, mazePaths, astar];
