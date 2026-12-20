const libraries = `des_system_lib std synopsys std_cell_lib des_system_lib dw02 dw01 ramlib ieee
dw01 ieee dw01 dware gtech
dw02 ieee dw02 dware
dw03 std synopsys dware dw03 dw02 dw01 ieee gtech
dw04 dw04 ieee dw01 dware gtech
dw05 dw05 ieee dware
dw06 dw06 ieee dware
dw07 ieee dware
dware ieee dware
gtech ieee gtech
ramlib std ieee
std_cell_lib ieee std_cell_lib
synopsys`;
const files = `top1 des1 ip1 ip2
top2 des1 ip2 ip3
ip1 extra1 ip1a ipcommon
ip2 ip2a ip2b ip2c ipcommon
des1 des1a des1b des1c
des1a des1a1 des1a2
des1c des1c1 extra1`;
// Preserve self edges and all names, including dependency-only vertices.
// Queries use -1 for a complete order and -2 for just the top-level files.
function graph(text, target) {
  const rows = text.split('\n').map((l) => l.split(' '));
  const names = [...new Set(rows.flat())];
  const edges = rows.flatMap(([name, ...others]) =>
    others.flatMap((dep) => [names.indexOf(name), names.indexOf(dep)])
  );
  return [
    names,
    edges,
    typeof target === 'string' ? names.indexOf(target) : target,
  ];
}
// Follow prerequisites recursively, then pick the first eligible item in
// input order. The native algorithms use iterative propagation.
function reference([names, edges, target]) {
  const deps = names.map(() => new Set());
  for (let i = 0; i < edges.length; i += 2) {
    if (edges[i] !== edges[i + 1]) {
      deps[edges[i]].add(edges[i + 1]);
    }
  }
  if (target === -2) {
    return names
      .filter((_, k) => deps[k].size > 0 && !deps.some((row) => row.has(k)))
      .join(' ');
  }
  const needed = new Set();
  function add(v) {
    if (!needed.has(v)) {
      needed.add(v);
      for (const d of deps[v]) {
        add(d);
      }
    }
  }
  if (target === -1) {
    names.forEach((_, i) => add(i));
  } else {
    add(target);
  }
  const result = [];
  while (needed.size) {
    const j = deps.findIndex(
      (row, k) => needed.has(k) && [...row].every((d) => !needed.has(d))
    );
    if (j < 0) {
      return 'cycle';
    }
    needed.delete(j);
    result.push(names[j]);
  }
  return result.join(' ');
}
const sources = {
  javascript: `function build(names, edges, target) {
  const size = names.length;
  const need = new Array(size).fill(0);
  const used = new Array(size).fill(0);
  const has = new Array(size).fill(0);
  if (target >= 0) {
    need[target] = 1;
  }
  for (let round = 0; round < size; round++) {
    let i = 0;
    while (i < edges.length) {
      const v = edges[i];
      const dep = edges[i + 1];
      if (v !== dep) {
        used[dep] = 1;
        has[v] = 1;
        if (need[v] === 1) {
          need[dep] = 1;
        }
      }
      i += 2;
    }
  }
  let remaining = 0;
  for (let j = 0; j < size; j++) {
    if (target === -1 || (target === -2 && has[j] === 1 && used[j] === 0)) {
      need[j] = 1;
    }
    remaining += need[j];
  }
  let out = "";
  while (remaining > 0) {
    let next = -1;
    for (let k = 0; k < size; k++) {
      if (need[k] === 1 && next < 0) {
        let ready = 1;
        let t = 0;
        while (t < edges.length) {
          const other = edges[t + 1];
          if (edges[t] === k && other !== k && need[other] === 1) {
            ready = 0;
          }
          t += 2;
        }
        if (ready === 1) {
          next = k;
        }
      }
    }
    if (next < 0) {
      return "cycle";
    }
    if (out !== "") {
      out += " ";
    }
    out += names[next];
    need[next] = 0;
    remaining--;
  }
  return out;
}`,
  python: `def build(names, edges, target):
    size = len(names)
    need = [0] * size
    used = [0] * size
    has = [0] * size
    if target >= 0:
        need[target] = 1
    for step in range(size):
        i = 0
        while i < len(edges):
            v = edges[i]
            dep = edges[i + 1]
            if v != dep:
                used[dep] = 1
                has[v] = 1
                if need[v] == 1:
                    need[dep] = 1
            i += 2
    remaining = 0
    for j in range(size):
        if target == -1 or (target == -2 and has[j] == 1 and used[j] == 0):
            need[j] = 1
        remaining += need[j]
    out = ""
    while remaining > 0:
        chosen = -1
        for k in range(size):
            if need[k] == 1 and chosen < 0:
                ready = 1
                t = 0
                while t < len(edges):
                    other = edges[t + 1]
                    if edges[t] == k and other != k and need[other] == 1:
                        ready = 0
                    t += 2
                if ready == 1:
                    chosen = k
        if chosen < 0:
            return "cycle"
        if out != "":
            out += " "
        out += names[chosen]
        need[chosen] = 0
        remaining -= 1
    return out`,
  go: `func build(names []string, edges []int, target int) string {
  size := len(names)
  need := make([]int, size)
  used := make([]int, size)
  has := make([]int, size)
  if target >= 0 {
    need[target] = 1
  }
  for round := 0; round < size; round++ {
    i := 0
    for i < len(edges) {
      v := edges[i]
      dep := edges[i + 1]
      if v != dep {
        used[dep] = 1
        has[v] = 1
        if need[v] == 1 {
          need[dep] = 1
        }
      }
      i += 2
    }
  }
  remaining := 0
  for j := 0; j < size; j++ {
    if target == -1 || (target == -2 && has[j] == 1 && used[j] == 0) {
      need[j] = 1
    }
    remaining += need[j]
  }
  out := ""
  for remaining > 0 {
    next := -1
    for k := 0; k < size; k++ {
      if need[k] == 1 && next < 0 {
        ready := 1
        t := 0
        for t < len(edges) {
          other := edges[t + 1]
          if edges[t] == k && other != k && need[other] == 1 {
            ready = 0
          }
          t += 2
        }
        if ready == 1 {
          next = k
        }
      }
    }
    if next < 0 {
      return "cycle"
    }
    if out != "" {
      out += " "
    }
    out += names[next]
    need[next] = 0
    remaining--
  }
  return out
}`,
  rust: `fn build(names: Vec<String>, edges: Vec<i64>, target: i64) -> String {
  let size = names.len() as i64;
  let mut need = vec![0; size as usize];
  let mut used = vec![0; size as usize];
  let mut has = vec![0; size as usize];
  if target >= 0 {
    need[target as usize] = 1;
  }
  for round in 0..size {
    let mut i = 0;
    while i < edges.len() as i64 {
      let v = edges[i as usize];
      let dep = edges[(i + 1) as usize];
      if v != dep {
        used[dep as usize] = 1;
        has[v as usize] = 1;
        if need[v as usize] == 1 {
          need[dep as usize] = 1;
        }
      }
      i += 2;
    }
  }
  let mut remaining = 0;
  for j in 0..size {
    if target == -1 || (target == -2 && has[j as usize] == 1 && used[j as usize] == 0) {
      need[j as usize] = 1;
    }
    remaining += need[j as usize];
  }
  let mut out = String::new();
  while remaining > 0 {
    let mut next = -1;
    for k in 0..size {
      if need[k as usize] == 1 && next < 0 {
        let mut ready = 1;
        let mut t = 0;
        while t < edges.len() as i64 {
          let other = edges[(t + 1) as usize];
          if edges[t as usize] == k && other != k && need[other as usize] == 1 {
            ready = 0;
          }
          t += 2;
        }
        if ready == 1 {
          next = k;
        }
      }
    }
    if next < 0 {
      return String::from("cycle");
    }
    if out != "" {
      out.push_str(" ");
    }
    out.push_str(&names[next as usize]);
    need[next as usize] = 0;
    remaining -= 1;
  }
  return out;
}`,
};
function task(pageid, revision, inputs) {
  return {
    pageid,
    revision,
    inputs,
    textLists: [0],
    name: 'build',
    expected: inputs.map(reference),
    ...sources,
  };
}
const order = task(2311, 418278, [
  graph(libraries, -1),
  graph(libraries.replace('dw01 ieee', 'dw01 dw04 ieee'), -1),
  graph('a a b\nb c\nc c', -1),
]);
const subset = task(
  5919,
  420458,
  [-2, 'top1', 'top2', 'ip1', 'extra1', -1].map((target) =>
    graph(files, target)
  )
);
export const buildOrders = [order, subset];
