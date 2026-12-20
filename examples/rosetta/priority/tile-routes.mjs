// Decimal digits from left to right are the nine tiles (0 is the blank).
// BFS over explicit strings supplies a reference shortest move sequence.
// A* uses a compact integer board and the Manhattan sum without the blank.
// The last case separately exercises the search budget guard.
const starts = [
  '123456780',
  '123456708',
  '123405786',
  '013425786',
  '413726058',
  '152483706',
  '123468075',
];
function bfs(start) {
  const queue = [[start, '']];
  const seen = new Set([start]);
  for (const [state, path] of queue) {
    if (state === '123456780') {
      return path;
    }
    const blank = state.indexOf('0');
    for (const [dir, delta] of [
      ['L', -1],
      ['R', 1],
      ['U', -3],
      ['D', 3],
    ]) {
      const j = blank + delta;
      if (
        j < 0 ||
        j >= 9 ||
        (Math.abs(delta) === 1 && Math.floor(blank / 3) !== Math.floor(j / 3))
      ) {
        continue;
      }
      const copy = [...state];
      [copy[blank], copy[j]] = [copy[j], copy[blank]];
      const key = copy.join('');
      if (!seen.has(key)) {
        queue.push([key, path + dir]);
        seen.add(key);
      }
    }
  }
  throw new Error('Unsolvable board');
}
export const puzzle = {
  inputs: [...starts.map((board) => [Number(board), 256]), [123405786, 1]],
  expected: [...starts.map(bfs), 'limit'],
  javascript: `function solve(board, budget) {
  const scale = [100000000, 10000000, 1000000, 100000, 10000, 1000, 100, 10, 1];
  const states = new Array(budget).fill(0);
  const costs = new Array(budget).fill(0);
  const score = new Array(budget).fill(0);
  const parent = new Array(budget).fill(0);
  const action = new Array(budget).fill(0);
  states[0] = board;
  let size = 1;
  let current = 0;
  while (current >= 0 && states[current] !== 123456780) {
    score[current] = -1;
    const state = states[current];
    let blank = 0;
    while (Math.floor(state / scale[blank]) % 10 !== 0) {
      blank++;
    }
    const offsets = [-1, 1, -3, 3];
    for (let d = 0; d < 4; d++) {
      const j = blank + offsets[d];
      if (j >= 0 && j < 9 && (d >= 2 || Math.floor(blank / 3) === Math.floor(j / 3))) {
        const tile = Math.floor(state / scale[j]) % 10;
        const next = state + tile * (scale[blank] - scale[j]);
        let k = 0;
        while (k < size && states[k] !== next) {
          k++;
        }
        const cost = costs[current] + 1;
        if (k === size || costs[k] > cost) {
          if (k === size) {
            if (size === budget) {
              return "limit";
            }
            size++;
          }
          states[k] = next;
          costs[k] = cost;
          parent[k] = current;
          action[k] = d;
          let h = 0;
          for (let p = 0; p < 9; p++) {
            const goal = Math.floor(next / scale[p]) % 10 - 1;
            if (goal >= 0) {
              let dx = p % 3 - goal % 3;
              let dy = Math.floor(p / 3) - Math.floor(goal / 3);
              if (dx < 0) {
                dx = -dx;
              }
              if (dy < 0) {
                dy = -dy;
              }
              h += dx + dy;
            }
          }
          score[k] = cost + h;
        }
      }
    }
    current = -1;
    for (let i = 0; i < size; i++) {
      if (score[i] >= 0 && (current < 0 || score[i] < score[current])) {
        current = i;
      }
    }
  }
  let path = "";
  while (current > 0) {
    if (action[current] === 0) {
      path = "L" + path;
    } else if (action[current] === 1) {
      path = "R" + path;
    } else if (action[current] === 2) {
      path = "U" + path;
    } else {
      path = "D" + path;
    }
    current = parent[current];
  }
  return path;
}`,
  python: `def solve(board, budget):
    scale = [100000000, 10000000, 1000000, 100000, 10000, 1000, 100, 10, 1]
    states = [0] * budget
    costs = [0] * budget
    score = [0] * budget
    parent = [0] * budget
    action = [0] * budget
    states[0] = board
    size = 1
    current = 0
    while current >= 0 and states[current] != 123456780:
        score[current] = -1
        state = states[current]
        blank = 0
        while state // scale[blank] % 10 != 0:
            blank += 1
        offsets = [-1, 1, -3, 3]
        for d in range(4):
            j = blank + offsets[d]
            if j >= 0 and j < 9 and (d >= 2 or blank // 3 == j // 3):
                tile = state // scale[j] % 10
                next_state = state + tile * (scale[blank] - scale[j])
                k = 0
                while k < size and states[k] != next_state:
                    k += 1
                cost = costs[current] + 1
                if k == size or costs[k] > cost:
                    if k == size:
                        if size == budget:
                            return "limit"
                        size += 1
                    states[k] = next_state
                    costs[k] = cost
                    parent[k] = current
                    action[k] = d
                    h = 0
                    for p in range(9):
                        goal = next_state // scale[p] % 10 - 1
                        if goal >= 0:
                            dx = p % 3 - goal % 3
                            dy = p // 3 - goal // 3
                            if dx < 0:
                                dx = -dx
                            if dy < 0:
                                dy = -dy
                            h += dx + dy
                    score[k] = cost + h
        current = -1
        for i in range(size):
            if score[i] >= 0 and (current < 0 or score[i] < score[current]):
                current = i
    path = ""
    while current > 0:
        if action[current] == 0:
            path = "L" + path
        elif action[current] == 1:
            path = "R" + path
        elif action[current] == 2:
            path = "U" + path
        else:
            path = "D" + path
        current = parent[current]
    return path`,
  go: `func solve(board int, budget int) string {
  scale := []int{100000000, 10000000, 1000000, 100000, 10000, 1000, 100, 10, 1}
  states := make([]int, budget)
  costs := make([]int, budget)
  score := make([]int, budget)
  parent := make([]int, budget)
  action := make([]int, budget)
  states[0] = board
  size := 1
  current := 0
  for current >= 0 && states[current] != 123456780 {
    score[current] = -1
    state := states[current]
    blank := 0
    for state / scale[blank] % 10 != 0 {
      blank++
    }
    offsets := []int{-1, 1, -3, 3}
    for d := 0; d < 4; d++ {
      j := blank + offsets[d]
      if j >= 0 && j < 9 && (d >= 2 || blank / 3 == j / 3) {
        tile := state / scale[j] % 10
        next := state + tile * (scale[blank] - scale[j])
        k := 0
        for k < size && states[k] != next {
          k++
        }
        cost := costs[current] + 1
        if k == size || costs[k] > cost {
          if k == size {
            if size == budget {
              return "limit"
            }
            size++
          }
          states[k] = next
          costs[k] = cost
          parent[k] = current
          action[k] = d
          h := 0
          for p := 0; p < 9; p++ {
            goal := next / scale[p] % 10 - 1
            if goal >= 0 {
              dx := p % 3 - goal % 3
              dy := p / 3 - goal / 3
              if dx < 0 {
                dx = -dx
              }
              if dy < 0 {
                dy = -dy
              }
              h += dx + dy
            }
          }
          score[k] = cost + h
        }
      }
    }
    current = -1
    for i := 0; i < size; i++ {
      if score[i] >= 0 && (current < 0 || score[i] < score[current]) {
        current = i
      }
    }
  }
  path := ""
  for current > 0 {
    if action[current] == 0 {
      path = "L" + path
    } else if action[current] == 1 {
      path = "R" + path
    } else if action[current] == 2 {
      path = "U" + path
    } else {
      path = "D" + path
    }
    current = parent[current]
  }
  return path
}`,
  rust: `fn solve(board: i64, budget: i64) -> String {
  let scale = vec![100000000, 10000000, 1000000, 100000, 10000, 1000, 100, 10, 1];
  let mut states = vec![0; budget as usize];
  let mut costs = vec![0; budget as usize];
  let mut score = vec![0; budget as usize];
  let mut parent = vec![0; budget as usize];
  let mut action = vec![0; budget as usize];
  states[0] = board;
  let mut size = 1;
  let mut current = 0;
  while current >= 0 && states[current as usize] != 123456780 {
    score[current as usize] = -1;
    let state = states[current as usize];
    let mut blank = 0;
    while state / scale[blank as usize] % 10 != 0 {
      blank += 1;
    }
    let offsets = vec![-1, 1, -3, 3];
    for d in 0..4 {
      let j = blank + offsets[d as usize];
      if j >= 0 && j < 9 && (d >= 2 || blank / 3 == j / 3) {
        let tile = state / scale[j as usize] % 10;
        let next = state + tile * (scale[blank as usize] - scale[j as usize]);
        let mut k = 0;
        while k < size && states[k as usize] != next {
          k += 1;
        }
        let cost = costs[current as usize] + 1;
        if k == size || costs[k as usize] > cost {
          if k == size {
            if size == budget {
              return String::from("limit");
            }
            size += 1;
          }
          states[k as usize] = next;
          costs[k as usize] = cost;
          parent[k as usize] = current;
          action[k as usize] = d;
          let mut h = 0;
          for p in 0..9 {
            let goal = next / scale[p as usize] % 10 - 1;
            if goal >= 0 {
              let mut dx = p % 3 - goal % 3;
              let mut dy = p / 3 - goal / 3;
              if dx < 0 {
                dx = -dx;
              }
              if dy < 0 {
                dy = -dy;
              }
              h += dx + dy;
            }
          }
          score[k as usize] = cost + h;
        }
      }
    }
    current = -1;
    for i in 0..size {
      if score[i as usize] >= 0 && (current < 0 || score[i as usize] < score[current as usize]) {
        current = i;
      }
    }
  }
  let mut path = String::new();
  while current > 0 {
    if action[current as usize] == 0 {
      path = format!("L{}", path);
    } else if action[current as usize] == 1 {
      path = format!("R{}", path);
    } else if action[current as usize] == 2 {
      path = format!("U{}", path);
    } else {
      path = format!("D{}", path);
    }
    current = parent[current as usize];
  }
  return path;
}`,
};
