// A fixed simulation seed makes repeated runs comparable across languages.
// p is in tenths. Site p denotes occupancy. Bond p denotes wall presence.
// Compare the native disjoint sets with a flood fill from a virtual top
// reservoir. A separate drain vertex models a missing bottom wall.
function estimate([width, p, site, seed]) {
  let state = seed;
  function sample() {
    state = (state * 48271) % 2147483647;
    return state / 2147483647 < p / 10;
  }
  const count = width * width;
  let reached = 0;
  for (let trial = 0; trial < 100; trial++) {
    const paths = Array.from({ length: count + 2 }, () => []);
    const open = Array.from({ length: count }, () => !site || sample());
    function link(a, b) {
      if (site ? !open[a] || (b < count && !open[b]) : sample()) {
        return;
      }
      paths[a].push(b);
      paths[b].push(a);
    }
    for (let cell = 0; cell < count; cell++) {
      link(cell, cell < width ? count : cell - width);
      if (cell % width !== 0) {
        link(cell, cell - 1);
      }
      if (cell >= count - width) {
        link(cell, count + 1);
      }
    }
    const wet = new Set([count]);
    for (const cell of wet) {
      for (const next of paths[cell]) {
        wet.add(next);
      }
    }
    if (wet.has(count + 1)) {
      reached++;
    }
  }
  return [10 * p, reached].join(' ');
}
const sources = {
  javascript: `function percolate(width, p, site, seed) {
  const count = width * width;
  const parent = new Array(count + 2).fill(0);
  const open = new Array(count + 2).fill(0);
  open[count] = 1;
  open[count + 1] = 1;
  let state = seed;
  let hits = 0;
  for (let trial = 0; trial < 100; trial++) {
    for (let i = 0; i < count + 2; i++) {
      parent[i] = i;
      if (site === 1 && i < count) {
        state = state * 48271 % 2147483647;
        open[i] = 0;
        if (state * 10 < p * 2147483647) {
          open[i] = 1;
        }
      }
    }
    for (let cell = 0; cell < count; cell++) {
      for (let direction = 0; direction < 3; direction++) {
        let neighbor = -1;
        if (direction === 0) {
          neighbor = cell - width;
          if (neighbor < 0) {
            neighbor = count;
          }
        } else if (direction === 1 && cell % width > 0) {
          neighbor = cell - 1;
        } else if (direction === 2 && cell >= count - width) {
          neighbor = count + 1;
        }
        if (neighbor >= 0) {
          let passable = open[cell] * open[neighbor];
          if (site === 0) {
            state = state * 48271 % 2147483647;
            if (state * 10 >= p * 2147483647) {
              passable = 1;
            }
          }
          if (passable === 1) {
            let a = cell;
            let b = neighbor;
            while (parent[a] !== a) {
              parent[a] = parent[parent[a]];
              a = parent[a];
            }
            while (parent[b] !== b) {
              parent[b] = parent[parent[b]];
              b = parent[b];
            }
            parent[b] = a;
          }
        }
      }
    }
    let top = count;
    let drain = count + 1;
    while (parent[top] !== top) {
      top = parent[top];
    }
    while (parent[drain] !== drain) {
      drain = parent[drain];
    }
    if (top === drain) {
      hits++;
    }
  }
  const percent = p * 10;
  return \`\${percent} \${hits}\`;
}`,
  python: `def percolate(width, p, site, seed):
    count = width * width
    parent = [0] * (count + 2)
    opened = [0] * (count + 2)
    opened[count] = 1
    opened[count + 1] = 1
    state = seed
    hits = 0
    for trial in range(100):
        for i in range(count + 2):
            parent[i] = i
            if site == 1 and i < count:
                state = state * 48271 % 2147483647
                opened[i] = 0
                if state * 10 < p * 2147483647:
                    opened[i] = 1
        for cell in range(count):
            for direction in range(3):
                neighbor = -1
                if direction == 0:
                    neighbor = cell - width
                    if neighbor < 0:
                        neighbor = count
                elif direction == 1 and cell % width > 0:
                    neighbor = cell - 1
                elif direction == 2 and cell >= count - width:
                    neighbor = count + 1
                if neighbor >= 0:
                    passable = opened[cell] * opened[neighbor]
                    if site == 0:
                        state = state * 48271 % 2147483647
                        if state * 10 >= p * 2147483647:
                            passable = 1
                    if passable == 1:
                        a = cell
                        b = neighbor
                        while parent[a] != a:
                            parent[a] = parent[parent[a]]
                            a = parent[a]
                        while parent[b] != b:
                            parent[b] = parent[parent[b]]
                            b = parent[b]
                        parent[b] = a
        top = count
        drain = count + 1
        while parent[top] != top:
            top = parent[top]
        while parent[drain] != drain:
            drain = parent[drain]
        if top == drain:
            hits += 1
    percent = p * 10
    return f"{percent} {hits}"`,
  go: `func percolate(width int, p int, site int, seed int) string {
  count := width * width
  parent := make([]int, count + 2)
  open := make([]int, count + 2)
  open[count] = 1
  open[count + 1] = 1
  state := seed
  hits := 0
  for trial := 0; trial < 100; trial++ {
    for i := 0; i < count + 2; i++ {
      parent[i] = i
      if site == 1 && i < count {
        state = state * 48271 % 2147483647
        open[i] = 0
        if state * 10 < p * 2147483647 {
          open[i] = 1
        }
      }
    }
    for cell := 0; cell < count; cell++ {
      for direction := 0; direction < 3; direction++ {
        neighbor := -1
        if direction == 0 {
          neighbor = cell - width
          if neighbor < 0 {
            neighbor = count
          }
        } else if direction == 1 && cell % width > 0 {
          neighbor = cell - 1
        } else if direction == 2 && cell >= count - width {
          neighbor = count + 1
        }
        if neighbor >= 0 {
          passable := open[cell] * open[neighbor]
          if site == 0 {
            state = state * 48271 % 2147483647
            if state * 10 >= p * 2147483647 {
              passable = 1
            }
          }
          if passable == 1 {
            a := cell
            b := neighbor
            for parent[a] != a {
              parent[a] = parent[parent[a]]
              a = parent[a]
            }
            for parent[b] != b {
              parent[b] = parent[parent[b]]
              b = parent[b]
            }
            parent[b] = a
          }
        }
      }
    }
    top := count
    drain := count + 1
    for parent[top] != top {
      top = parent[top]
    }
    for parent[drain] != drain {
      drain = parent[drain]
    }
    if top == drain {
      hits++
    }
  }
  percent := p * 10
  return fmt.Sprintf("%v %v", percent, hits)
}`,
  rust: `fn percolate(width: i64, p: i64, site: i64, seed: i64) -> String {
  let count = width * width;
  let mut parent = vec![0; (count + 2) as usize];
  let mut open = vec![0; (count + 2) as usize];
  open[count as usize] = 1;
  open[(count + 1) as usize] = 1;
  let mut state = seed;
  let mut hits = 0;
  for trial in 0..100 {
    for i in 0..count + 2 {
      parent[i as usize] = i;
      if site == 1 && i < count {
        state = state * 48271 % 2147483647;
        open[i as usize] = 0;
        if state * 10 < p * 2147483647 {
          open[i as usize] = 1;
        }
      }
    }
    for cell in 0..count {
      for direction in 0..3 {
        let mut neighbor = -1;
        if direction == 0 {
          neighbor = cell - width;
          if neighbor < 0 {
            neighbor = count;
          }
        } else if direction == 1 && cell % width > 0 {
          neighbor = cell - 1;
        } else if direction == 2 && cell >= count - width {
          neighbor = count + 1;
        }
        if neighbor >= 0 {
          let mut passable = open[cell as usize] * open[neighbor as usize];
          if site == 0 {
            state = state * 48271 % 2147483647;
            if state * 10 >= p * 2147483647 {
              passable = 1;
            }
          }
          if passable == 1 {
            let mut a = cell;
            let mut b = neighbor;
            while parent[a as usize] != a {
              parent[a as usize] = parent[parent[a as usize] as usize];
              a = parent[a as usize];
            }
            while parent[b as usize] != b {
              parent[b as usize] = parent[parent[b as usize] as usize];
              b = parent[b as usize];
            }
            parent[b as usize] = a;
          }
        }
      }
    }
    let mut top = count;
    let mut drain = count + 1;
    while parent[top as usize] != top {
      top = parent[top as usize];
    }
    while parent[drain as usize] != drain {
      drain = parent[drain as usize];
    }
    if top == drain {
      hits += 1;
    }
  }
  let percent = p * 10;
  return format!("{} {}", percent, hits);
}`,
};
function trials(pageid, revision, width, site) {
  const inputs = Array.from({ length: 11 }, (_, p) => [width, p, site, 17]);
  return {
    pageid,
    revision,
    inputs,
    expected: inputs.map(estimate),
    name: 'percolate',
    ...sources,
  };
}
const bonds = trials(9677, 414389, 10, 0);
const sites = trials(9679, 414392, 15, 1);
// Print n, p, measured density and limiting density as exact fractions.
// Count regular-expression runs independently of the transition counter.
const samples = [1, 3, 5, 7, 9].flatMap((p) =>
  [10, 100, 1000].map((n) => [n, p, 37])
);
const runs = {
  pageid: 9683,
  revision: 414391,
  name: 'density',
  inputs: samples,
  expected: samples.map(([n, p, seed]) => {
    let state = seed,
      total = 0;
    for (let trial = 0; trial < 100; trial++) {
      const bits = Array.from({ length: n }, () => {
        state = (state * 48271) % 2147483647;
        return Number(state / 2147483647 < p / 10);
      }).join('');
      total += (bits.match(/1+/g) ?? []).length;
    }
    return [n, `${p}/10`, `${total}/${100 * n}`, `${p * (10 - p)}/100`].join(
      ' '
    );
  }),
  javascript: `function density(size, p, seed) {
  let total = 0;
  let state = seed;
  for (let trial = 0; trial < 100; trial++) {
    let last = 0;
    for (let i = 0; i < size; i++) {
      state = state * 48271 % 2147483647;
      if (state * 10 < p * 2147483647) {
        if (last === 0) {
          total++;
        }
        last = 1;
      } else {
        last = 0;
      }
    }
  }
  const length = size * 100;
  const limit = p * (10 - p);
  return \`\${size} \${p}/10 \${total}/\${length} \${limit}/100\`;
}`,
  python: `def density(size, p, seed):
    total = 0
    state = seed
    for trial in range(100):
        last = 0
        for i in range(size):
            state = state * 48271 % 2147483647
            if state * 10 < p * 2147483647:
                if last == 0:
                    total += 1
                last = 1
            else:
                last = 0
    length = size * 100
    limit = p * (10 - p)
    return f"{size} {p}/10 {total}/{length} {limit}/100"`,
  go: `func density(size int, p int, seed int) string {
  total := 0
  state := seed
  for trial := 0; trial < 100; trial++ {
    last := 0
    for i := 0; i < size; i++ {
      state = state * 48271 % 2147483647
      if state * 10 < p * 2147483647 {
        if last == 0 {
          total++
        }
        last = 1
      } else {
        last = 0
      }
    }
  }
  length := size * 100
  limit := p * (10 - p)
  return fmt.Sprintf("%v %v/10 %v/%v %v/100", size, p, total, length, limit)
}`,
  rust: `fn density(size: i64, p: i64, seed: i64) -> String {
  let mut total = 0;
  let mut state = seed;
  for trial in 0..100 {
    let mut last = 0;
    for i in 0..size {
      state = state * 48271 % 2147483647;
      if state * 10 < p * 2147483647 {
        if last == 0 {
          total += 1;
        }
        last = 1;
      } else {
        last = 0;
      }
    }
  }
  let length = size * 100;
  let limit = p * (10 - p);
  return format!("{} {}/10 {}/{} {}/100", size, p, total, length, limit);
}`,
};
export const percolationModels = [bonds, sites, runs];
