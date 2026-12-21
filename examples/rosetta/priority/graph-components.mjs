// Convert adjacency lists to compact offsets so each edge is visited
// once per pass. The oracle computes reachability in both directions
// and labels each component by its smallest vertex.
const graphs = [
  [[1], [2], [0], [1, 2, 4], [3, 5], [2, 6], [5], [4, 6, 7]],
  [[], [0], [1], [2], [3]],
  [[1], [2, 3], [0, 3], [4], [3], [], [6]],
  [[1, 2], [0], [3], [0]],
  [[0]],
];
function compact(rows) {
  const starts = [0];
  for (const row of rows) {
    starts.push(starts.at(-1) + row.length);
  }
  return [starts, rows.flat()];
}
const inputs = graphs.map(compact);
function labelsFor(rows) {
  const paths = rows.map((row, i) => new Set([i, ...row]));
  for (let k = 0; k < rows.length; k++) {
    for (const targets of paths) {
      if (targets.has(k)) {
        for (const target of paths[k]) {
          targets.add(target);
        }
      }
    }
  }
  return paths.map((row, i) =>
    paths.findIndex((other, j) => other.has(i) && row.has(j))
  );
}
const expected = graphs.map((rows) => labelsFor(rows).join(' '));
const report = {
  javascript: `  let out = "";
  for (let a = 0; a < n; a++) {
    if (a > 0) {
      out += " ";
    }
    const label = labels[a];
    out = \`\${out}\${label}\`;
  }
  return out;
}`,
  python: `    out = ""
    for a in range(n):
        if a > 0:
            out += " "
        label = labels[a]
        out = f"{out}{label}"
    return out`,
  go: `  out := ""
  for a := 0; a < n; a++ {
    if a > 0 {
      out += " "
    }
    label := labels[a]
    out = fmt.Sprintf("%v%v", out, label)
  }
  return out
}`,
  rust: `  let mut out = String::new();
  for a in 0..n {
    if a > 0 {
      out.push_str(" ");
    }
    let label = labels[a as usize];
    out = format!("{}{}", out, label);
  }
  return out;
}`,
};
const tarjan = {
  pageid: 11579,
  revision: 418361,
  name: 'components',
  inputs,
  expected,
  javascript: `function components(starts, edges) {
  const n = starts.length - 1;
  const labels = new Array(n).fill(0);
  const number = new Array(n).fill(0);
  const low = new Array(n).fill(0);
  const active = new Array(n).fill(0);
  const stack = new Array(n).fill(0);
  const frame = new Array(n).fill(0);
  const cursor = new Array(n).fill(0);
  let length = 0;
  let clock = 0;
  for (let start = 0; start < n; start++) {
    if (number[start] === 0) {
      let depth = 0;
      frame[0] = start;
      while (depth >= 0) {
        const v = frame[depth];
        if (number[v] === 0) {
          clock++;
          number[v] = clock;
          low[v] = clock;
          cursor[v] = starts[v];
          stack[length] = v;
          length++;
          active[v] = 1;
        }
        if (cursor[v] < starts[v + 1]) {
          const w = edges[cursor[v]];
          cursor[v]++;
          if (number[w] === 0) {
            depth++;
            frame[depth] = w;
          } else if (active[w] === 1 && number[w] < low[v]) {
            low[v] = number[w];
          }
        } else {
          if (low[v] === number[v]) {
            const end = length;
            let minimum = v;
            let popped = -1;
            while (popped !== v) {
              length--;
              popped = stack[length];
              active[popped] = 0;
              if (popped < minimum) {
                minimum = popped;
              }
            }
            for (let k = length; k < end; k++) {
              labels[stack[k]] = minimum;
            }
          }
          depth--;
          if (depth >= 0 && low[v] < low[frame[depth]]) {
            low[frame[depth]] = low[v];
          }
        }
      }
    }
  }
${report.javascript}`,
  python: `def components(starts, edges):
    n = len(starts) - 1
    labels = [0] * n
    number = [0] * n
    low = [0] * n
    active = [0] * n
    stack = [0] * n
    frame = [0] * n
    cursor = [0] * n
    length = 0
    clock = 0
    for start in range(n):
        if number[start] == 0:
            depth = 0
            frame[0] = start
            while depth >= 0:
                v = frame[depth]
                if number[v] == 0:
                    clock += 1
                    number[v] = clock
                    low[v] = clock
                    cursor[v] = starts[v]
                    stack[length] = v
                    length += 1
                    active[v] = 1
                if cursor[v] < starts[v + 1]:
                    w = edges[cursor[v]]
                    cursor[v] += 1
                    if number[w] == 0:
                        depth += 1
                        frame[depth] = w
                    elif active[w] == 1 and number[w] < low[v]:
                        low[v] = number[w]
                else:
                    if low[v] == number[v]:
                        end = length
                        minimum = v
                        popped = -1
                        while popped != v:
                            length -= 1
                            popped = stack[length]
                            active[popped] = 0
                            if popped < minimum:
                                minimum = popped
                        for k in range(length, end):
                            labels[stack[k]] = minimum
                    depth -= 1
                    if depth >= 0 and low[v] < low[frame[depth]]:
                        low[frame[depth]] = low[v]
${report.python}`,
  go: `func components(starts []int, edges []int) string {
  n := len(starts) - 1
  labels := make([]int, n)
  number := make([]int, n)
  low := make([]int, n)
  active := make([]int, n)
  stack := make([]int, n)
  frame := make([]int, n)
  cursor := make([]int, n)
  length := 0
  clock := 0
  for start := 0; start < n; start++ {
    if number[start] == 0 {
      depth := 0
      frame[0] = start
      for depth >= 0 {
        v := frame[depth]
        if number[v] == 0 {
          clock++
          number[v] = clock
          low[v] = clock
          cursor[v] = starts[v]
          stack[length] = v
          length++
          active[v] = 1
        }
        if cursor[v] < starts[v + 1] {
          w := edges[cursor[v]]
          cursor[v]++
          if number[w] == 0 {
            depth++
            frame[depth] = w
          } else if active[w] == 1 && number[w] < low[v] {
            low[v] = number[w]
          }
        } else {
          if low[v] == number[v] {
            end := length
            minimum := v
            popped := -1
            for popped != v {
              length--
              popped = stack[length]
              active[popped] = 0
              if popped < minimum {
                minimum = popped
              }
            }
            for k := length; k < end; k++ {
              labels[stack[k]] = minimum
            }
          }
          depth--
          if depth >= 0 && low[v] < low[frame[depth]] {
            low[frame[depth]] = low[v]
          }
        }
      }
    }
  }
${report.go}`,
  rust: `fn components(starts: Vec<i64>, edges: Vec<i64>) -> String {
  let n = starts.len() as i64 - 1;
  let mut labels = vec![0; n as usize];
  let mut number = vec![0; n as usize];
  let mut low = vec![0; n as usize];
  let mut active = vec![0; n as usize];
  let mut stack = vec![0; n as usize];
  let mut frame = vec![0; n as usize];
  let mut cursor = vec![0; n as usize];
  let mut length = 0;
  let mut clock = 0;
  for start in 0..n {
    if number[start as usize] == 0 {
      let mut depth = 0;
      frame[0] = start;
      while depth >= 0 {
        let v = frame[depth as usize];
        if number[v as usize] == 0 {
          clock += 1;
          number[v as usize] = clock;
          low[v as usize] = clock;
          cursor[v as usize] = starts[v as usize];
          stack[length as usize] = v;
          length += 1;
          active[v as usize] = 1;
        }
        if cursor[v as usize] < starts[(v + 1) as usize] {
          let w = edges[cursor[v as usize] as usize];
          cursor[v as usize] += 1;
          if number[w as usize] == 0 {
            depth += 1;
            frame[depth as usize] = w;
          } else if active[w as usize] == 1 && number[w as usize] < low[v as usize] {
            low[v as usize] = number[w as usize];
          }
        } else {
          if low[v as usize] == number[v as usize] {
            let end = length;
            let mut minimum = v;
            let mut popped = -1;
            while popped != v {
              length -= 1;
              popped = stack[length as usize];
              active[popped as usize] = 0;
              if popped < minimum {
                minimum = popped;
              }
            }
            for k in length..end {
              labels[stack[k as usize] as usize] = minimum;
            }
          }
          depth -= 1;
          if depth >= 0 && low[v as usize] < low[frame[depth as usize] as usize] {
            low[frame[depth as usize] as usize] = low[v as usize];
          }
        }
      }
    }
  }
${report.rust}`,
};
// Store outgoing and incoming neighborhoods consecutively in the same
// adjacency table. Kosaraju traverses them in opposite finishing orders.
const doubled = graphs.map((rows) => {
  const reverse = rows.map(() => []);
  for (const [v, neighbors] of rows.entries()) {
    for (const w of neighbors) {
      reverse[w].push(v);
    }
  }
  const all = [...rows, ...reverse];
  const offsets = [0];
  for (const row of all) {
    offsets.push(offsets.at(-1) + row.length);
  }
  return [offsets, all.flat()];
});
const kosaraju = {
  pageid: 11581,
  revision: 418359,
  name: 'components',
  inputs: doubled,
  expected,
  javascript: `function components(starts, edges) {
  const n = Math.floor(starts.length / 2);
  const labels = new Array(n).fill(0);
  const seen = new Array(n).fill(0);
  const frame = new Array(n).fill(0);
  const cursor = new Array(n).fill(0);
  const order = new Array(n).fill(0);
  const group = new Array(n).fill(0);
  let length = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      let start = i;
      if (pass === 1) {
        start = order[n - 1 - i];
      }
      if (seen[start] === pass) {
        let minimum = start;
        let size = 0;
        let depth = 0;
        frame[0] = start;
        while (depth >= 0) {
          const v = frame[depth];
          const row = v + pass * n;
          if (seen[v] === pass) {
            seen[v]++;
            cursor[v] = starts[row];
          }
          if (cursor[v] < starts[row + 1]) {
            const w = edges[cursor[v]];
            cursor[v]++;
            if (seen[w] === pass) {
              depth++;
              frame[depth] = w;
            }
          } else {
            if (pass === 0) {
              order[length] = v;
              length++;
            } else {
              group[size] = v;
              size++;
              if (v < minimum) {
                minimum = v;
              }
            }
            depth--;
          }
        }
        for (let k = 0; k < size; k++) {
          labels[group[k]] = minimum;
        }
      }
    }
  }
${report.javascript}`,
  python: `def components(starts, edges):
    n = len(starts) // 2
    labels = [0] * n
    seen = [0] * n
    frame = [0] * n
    cursor = [0] * n
    order = [0] * n
    group = [0] * n
    length = 0
    for phase in range(2):
        for i in range(n):
            start = i
            if phase == 1:
                start = order[n - 1 - i]
            if seen[start] == phase:
                minimum = start
                size = 0
                depth = 0
                frame[0] = start
                while depth >= 0:
                    v = frame[depth]
                    row = v + phase * n
                    if seen[v] == phase:
                        seen[v] += 1
                        cursor[v] = starts[row]
                    if cursor[v] < starts[row + 1]:
                        w = edges[cursor[v]]
                        cursor[v] += 1
                        if seen[w] == phase:
                            depth += 1
                            frame[depth] = w
                    else:
                        if phase == 0:
                            order[length] = v
                            length += 1
                        else:
                            group[size] = v
                            size += 1
                            if v < minimum:
                                minimum = v
                        depth -= 1
                for k in range(size):
                    labels[group[k]] = minimum
${report.python}`,
  go: `func components(starts []int, edges []int) string {
  n := len(starts) / 2
  labels := make([]int, n)
  seen := make([]int, n)
  frame := make([]int, n)
  cursor := make([]int, n)
  order := make([]int, n)
  group := make([]int, n)
  length := 0
  for phase := 0; phase < 2; phase++ {
    for i := 0; i < n; i++ {
      start := i
      if phase == 1 {
        start = order[n - 1 - i]
      }
      if seen[start] == phase {
        minimum := start
        size := 0
        depth := 0
        frame[0] = start
        for depth >= 0 {
          v := frame[depth]
          row := v + phase * n
          if seen[v] == phase {
            seen[v]++
            cursor[v] = starts[row]
          }
          if cursor[v] < starts[row + 1] {
            w := edges[cursor[v]]
            cursor[v]++
            if seen[w] == phase {
              depth++
              frame[depth] = w
            }
          } else {
            if phase == 0 {
              order[length] = v
              length++
            } else {
              group[size] = v
              size++
              if v < minimum {
                minimum = v
              }
            }
            depth--
          }
        }
        for k := 0; k < size; k++ {
          labels[group[k]] = minimum
        }
      }
    }
  }
${report.go}`,
  rust: `fn components(starts: Vec<i64>, edges: Vec<i64>) -> String {
  let n = starts.len() as i64 / 2;
  let mut labels = vec![0; n as usize];
  let mut seen = vec![0; n as usize];
  let mut frame = vec![0; n as usize];
  let mut cursor = vec![0; n as usize];
  let mut order = vec![0; n as usize];
  let mut group = vec![0; n as usize];
  let mut length = 0;
  for phase in 0..2 {
    for i in 0..n {
      let mut start = i;
      if phase == 1 {
        start = order[(n - 1 - i) as usize];
      }
      if seen[start as usize] == phase {
        let mut minimum = start;
        let mut size = 0;
        let mut depth = 0;
        frame[0] = start;
        while depth >= 0 {
          let v = frame[depth as usize];
          let row = v + phase * n;
          if seen[v as usize] == phase {
            seen[v as usize] += 1;
            cursor[v as usize] = starts[row as usize];
          }
          if cursor[v as usize] < starts[(row + 1) as usize] {
            let w = edges[cursor[v as usize] as usize];
            cursor[v as usize] += 1;
            if seen[w as usize] == phase {
              depth += 1;
              frame[depth as usize] = w;
            }
          } else {
            if phase == 0 {
              order[length as usize] = v;
              length += 1;
            } else {
              group[size as usize] = v;
              size += 1;
              if v < minimum {
                minimum = v;
              }
            }
            depth -= 1;
          }
        }
        for k in 0..size {
          labels[group[k as usize] as usize] = minimum;
        }
      }
    }
  }
${report.rust}`,
};

// The labels use minimum vertex IDs. Report each component's vertices
// explicitly, then the ID of the first queried vertex and joint membership.
const sample = [
  [6, 1, 5],
  [],
  [3, 0],
  [2, 5],
  [2],
  [4, 3],
  [0, 4, 9],
  [6, 8],
  [9, 7],
  [10, 11],
  [12],
  [12],
  [9],
];
const queries = [
  [sample, 0, 3],
  [sample, 0, 7],
  [sample, 9, 12],
  [sample, 1, 1],
  [[[1, 1], [0], [2]], 2, 1],
  [[], -1, -1],
];
const gabow = {
  pageid: 21051,
  revision: 418196,
  name: 'components',
  inputs: queries.map(([rows, x, y]) => [...compact(rows), x, y]),
  expected: queries.map(([rows, x, y]) => {
    const values = labelsFor(rows);
    const groups = [...new Set(values)].map((id) =>
      values.flatMap((v, i) => (v === id ? [i] : [])).join(' ')
    );
    return [
      groups.length,
      ...groups,
      ...(x < 0 ? [] : [values[x], Number(values[x] === values[y])]),
    ].join('|');
  }),
  javascript: `function components(starts, edges, x, y) {
  const n = starts.length - 1;
  const labels = new Array(n).fill(0);
  const number = new Array(n).fill(0);
  const roots = new Array(n).fill(0);
  const active = new Array(n).fill(0);
  const stack = new Array(n).fill(0);
  const frame = new Array(n).fill(0);
  const cursor = new Array(n).fill(0);
  let length = 0;
  let top = 0;
  let count = 0;
  let clock = 0;
  for (let start = 0; start < n; start++) {
    if (number[start] === 0) {
      let depth = 0;
      frame[0] = start;
      while (depth >= 0) {
        const v = frame[depth];
        if (number[v] === 0) {
          clock++;
          number[v] = clock;
          roots[top] = v;
          top++;
          cursor[v] = starts[v];
          stack[length] = v;
          length++;
          active[v] = 1;
        }
        if (cursor[v] < starts[v + 1]) {
          const w = edges[cursor[v]];
          cursor[v]++;
          if (number[w] === 0) {
            depth++;
            frame[depth] = w;
          } else if (active[w] === 1) {
            while (number[roots[top - 1]] > number[w]) {
              top--;
            }
          }
        } else {
          if (roots[top - 1] === v) {
            top--;
            count++;
            const end = length;
            let minimum = v;
            let popped = -1;
            while (popped !== v) {
              length--;
              popped = stack[length];
              active[popped] = 0;
              if (popped < minimum) {
                minimum = popped;
              }
            }
            for (let k = length; k < end; k++) {
              labels[stack[k]] = minimum;
            }
          }
          depth--;
        }
      }
    }
  }
  let out = \`\${count}\`;
  for (let a = 0; a < n; a++) {
    if (labels[a] === a) {
      out = \`\${out}|\${a}\`;
      for (let b = a + 1; b < n; b++) {
        if (labels[b] === a) {
          out = \`\${out} \${b}\`;
        }
      }
    }
  }
  if (x >= 0) {
    const id = labels[x];
    let same = 0;
    if (id === labels[y]) {
      same = 1;
    }
    out = \`\${out}|\${id}|\${same}\`;
  }
  return out;
}`,
  python: `def components(starts, edges, x, y):
    n = len(starts) - 1
    labels = [0] * n
    number = [0] * n
    roots = [0] * n
    active = [0] * n
    stack = [0] * n
    frame = [0] * n
    cursor = [0] * n
    length = 0
    top = 0
    count = 0
    clock = 0
    for start in range(n):
        if number[start] == 0:
            depth = 0
            frame[0] = start
            while depth >= 0:
                v = frame[depth]
                if number[v] == 0:
                    clock += 1
                    number[v] = clock
                    roots[top] = v
                    top += 1
                    cursor[v] = starts[v]
                    stack[length] = v
                    length += 1
                    active[v] = 1
                if cursor[v] < starts[v + 1]:
                    w = edges[cursor[v]]
                    cursor[v] += 1
                    if number[w] == 0:
                        depth += 1
                        frame[depth] = w
                    elif active[w] == 1:
                        while number[roots[top - 1]] > number[w]:
                            top -= 1
                else:
                    if roots[top - 1] == v:
                        top -= 1
                        count += 1
                        end = length
                        minimum = v
                        popped = -1
                        while popped != v:
                            length -= 1
                            popped = stack[length]
                            active[popped] = 0
                            if popped < minimum:
                                minimum = popped
                        for k in range(length, end):
                            labels[stack[k]] = minimum
                    depth -= 1
    out = f"{count}"
    for a in range(n):
        if labels[a] == a:
            out = f"{out}|{a}"
            for b in range(a + 1, n):
                if labels[b] == a:
                    out = f"{out} {b}"
    if x >= 0:
        ident = labels[x]
        same = 0
        if ident == labels[y]:
            same = 1
        out = f"{out}|{ident}|{same}"
    return out`,
  go: `func components(starts []int, edges []int, x int, y int) string {
  n := len(starts) - 1
  labels := make([]int, n)
  number := make([]int, n)
  roots := make([]int, n)
  active := make([]int, n)
  stack := make([]int, n)
  frame := make([]int, n)
  cursor := make([]int, n)
  length := 0
  top := 0
  count := 0
  clock := 0
  for start := 0; start < n; start++ {
    if number[start] == 0 {
      depth := 0
      frame[0] = start
      for depth >= 0 {
        v := frame[depth]
        if number[v] == 0 {
          clock++
          number[v] = clock
          roots[top] = v
          top++
          cursor[v] = starts[v]
          stack[length] = v
          length++
          active[v] = 1
        }
        if cursor[v] < starts[v + 1] {
          w := edges[cursor[v]]
          cursor[v]++
          if number[w] == 0 {
            depth++
            frame[depth] = w
          } else if active[w] == 1 {
            for number[roots[top - 1]] > number[w] {
              top--
            }
          }
        } else {
          if roots[top - 1] == v {
            top--
            count++
            end := length
            minimum := v
            popped := -1
            for popped != v {
              length--
              popped = stack[length]
              active[popped] = 0
              if popped < minimum {
                minimum = popped
              }
            }
            for k := length; k < end; k++ {
              labels[stack[k]] = minimum
            }
          }
          depth--
        }
      }
    }
  }
  out := fmt.Sprintf("%v", count)
  for a := 0; a < n; a++ {
    if labels[a] == a {
      out = fmt.Sprintf("%v|%v", out, a)
      for b := a + 1; b < n; b++ {
        if labels[b] == a {
          out = fmt.Sprintf("%v %v", out, b)
        }
      }
    }
  }
  if x >= 0 {
    id := labels[x]
    same := 0
    if id == labels[y] {
      same = 1
    }
    out = fmt.Sprintf("%v|%v|%v", out, id, same)
  }
  return out
}`,
  rust: `fn components(starts: Vec<i64>, edges: Vec<i64>, x: i64, y: i64) -> String {
  let n = starts.len() as i64 - 1;
  let mut labels = vec![0; n as usize];
  let mut number = vec![0; n as usize];
  let mut roots = vec![0; n as usize];
  let mut active = vec![0; n as usize];
  let mut stack = vec![0; n as usize];
  let mut frame = vec![0; n as usize];
  let mut cursor = vec![0; n as usize];
  let mut length = 0;
  let mut top = 0;
  let mut count = 0;
  let mut clock = 0;
  for start in 0..n {
    if number[start as usize] == 0 {
      let mut depth = 0;
      frame[0] = start;
      while depth >= 0 {
        let v = frame[depth as usize];
        if number[v as usize] == 0 {
          clock += 1;
          number[v as usize] = clock;
          roots[top as usize] = v;
          top += 1;
          cursor[v as usize] = starts[v as usize];
          stack[length as usize] = v;
          length += 1;
          active[v as usize] = 1;
        }
        if cursor[v as usize] < starts[(v + 1) as usize] {
          let w = edges[cursor[v as usize] as usize];
          cursor[v as usize] += 1;
          if number[w as usize] == 0 {
            depth += 1;
            frame[depth as usize] = w;
          } else if active[w as usize] == 1 {
            while number[roots[(top - 1) as usize] as usize] > number[w as usize] {
              top -= 1;
            }
          }
        } else {
          if roots[(top - 1) as usize] == v {
            top -= 1;
            count += 1;
            let end = length;
            let mut minimum = v;
            let mut popped = -1;
            while popped != v {
              length -= 1;
              popped = stack[length as usize];
              active[popped as usize] = 0;
              if popped < minimum {
                minimum = popped;
              }
            }
            for k in length..end {
              labels[stack[k as usize] as usize] = minimum;
            }
          }
          depth -= 1;
        }
      }
    }
  }
  let mut out = format!("{}", count);
  for a in 0..n {
    if labels[a as usize] == a {
      out = format!("{}|{}", out, a);
      for b in a + 1..n {
        if labels[b as usize] == a {
          out = format!("{} {}", out, b);
        }
      }
    }
  }
  if x >= 0 {
    let id = labels[x as usize];
    let mut same = 0;
    if id == labels[y as usize] {
      same = 1;
    }
    out = format!("{}|{}|{}", out, id, same);
  }
  return out;
}`,
};

export const graphComponents = [tarjan, kosaraju, gabow];
