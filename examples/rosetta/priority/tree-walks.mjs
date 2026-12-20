import { withText } from './strings.mjs';
// Full binary trees in prefix order use -1 for a branch followed by
// two subtrees. Compare nonnegative leaves as they arrive, without
// materializing either fringe. The oracle flattens the original trees.
const pairs = [
  [
    [1, [2, [3, 4]]],
    [
      [1, 2],
      [3, 4],
    ],
  ],
  [
    [[1, 2], 3],
    [1, [3, 2]],
  ],
  [
    [1, [2, 3]],
    [1, 2],
  ],
  [
    [1, 2],
    [1, [2, 3]],
  ],
  [0, 0],
  [1, 0],
  [
    [
      [1, 1],
      [0, 2],
    ],
    [1, [1, [0, 2]]],
  ],
];
function encode(tree) {
  return Array.isArray(tree) ? [-1, ...tree.flatMap(encode)] : [tree];
}
const fringe = {
  pageid: 8892,
  revision: 420127,
  name: 'same',
  inputs: pairs.map((pair) => pair.map(encode)),
  predicates: true,
  expected: pairs.map(([a, b]) =>
    Number([a].flat(Infinity).join() === [b].flat(Infinity).join())
  ),
  javascript: `function same(left, right) {
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    while (left[i] === -1) {
      i++;
    }
    while (right[j] === -1) {
      j++;
    }
    if (left[i] !== right[j]) {
      return false;
    }
    i++;
    j++;
  }
  return i === left.length && j === right.length;
}`,
  python: `def same(left, right):
    i = 0
    j = 0
    while i < len(left) and j < len(right):
        while left[i] == -1:
            i += 1
        while right[j] == -1:
            j += 1
        if left[i] != right[j]:
            return False
        i += 1
        j += 1
    return i == len(left) and j == len(right)`,
  go: `func same(left []int, right []int) bool {
  i := 0
  j := 0
  for i < len(left) && j < len(right) {
    for left[i] == -1 {
      i++
    }
    for right[j] == -1 {
      j++
    }
    if left[i] != right[j] {
      return false
    }
    i++
    j++
  }
  return i == len(left) && j == len(right)
}`,
  rust: `fn same(left: Vec<i64>, right: Vec<i64>) -> bool {
  let mut i = 0;
  let mut j = 0;
  while i < left.len() as i64 && j < right.len() as i64 {
    while left[i as usize] == -1 {
      i += 1;
    }
    while right[j as usize] == -1 {
      j += 1;
    }
    if left[i as usize] != right[j as usize] {
      return false;
    }
    i += 1;
    j += 1;
  }
  return i == left.len() as i64 && j == right.len() as i64;
}`,
};

// Equal weights use first appearance, followed by creation order.
// The reference descends from the root of a stable sorted queue.
// Native programs select minima by scanning and walk parent pointers.
function codes(text) {
  const freq = new Map();
  for (const c of text) {
    freq.set(c, (freq.get(c) ?? 0) + 1);
  }
  const heap = [...freq].map(([symbol, weight]) => ({ symbol, weight }));
  while (heap.length > 1) {
    heap.sort((a, b) => a.weight - b.weight);
    const [left, right] = heap.splice(0, 2);
    heap.push({ weight: left.weight + right.weight, left, right });
  }
  const table = new Map();
  function visit(node, path) {
    if (node.symbol) {
      table.set(node.symbol, path || '0');
    } else {
      visit(node.left, `${path}0`);
      visit(node.right, `${path}1`);
    }
  }
  if (heap.length) {
    visit(heap[0], '');
  }
  return [...freq.keys()].map((c) => `${c}=${table.get(c)}`).join('\n');
}
const messages = [
  'this is an example for huffman encoding',
  'banana',
  'π猫π猫abc',
  'zzzz',
  '',
];
const huffman = withText({
  pageid: 1952,
  revision: 419334,
  name: 'table',
  inputs: messages.map((s) => [s]),
  expected: messages.map(codes),
  javascript: `function table(text) {
  const size = ut_scalar_length(text);
  const weight = new Array(2 * size).fill(0);
  const parent = new Array(2 * size).fill(0);
  const bits = new Array(2 * size).fill(0);
  let letters = "";
  let leaves = 0;
  for (let i = 0; i < size; i++) {
    const c = ut_scalar_at(text, i);
    let pos = 0;
    while (pos < leaves && ut_scalar_at(letters, pos) !== c) {
      pos++;
    }
    if (pos === leaves) {
      letters += c;
      leaves++;
    }
    weight[pos]++;
  }
  for (let node = leaves; node < 2 * leaves - 1; node++) {
    for (let bit = 0; bit < 2; bit++) {
      let best = -1;
      for (let j = 0; j < node; j++) {
        if (parent[j] === 0 && (best < 0 || weight[j] < weight[best])) {
          best = j;
        }
      }
      parent[best] = node;
      bits[best] = bit;
      weight[node] += weight[best];
    }
  }
  let out = "";
  for (let k = 0; k < leaves; k++) {
    let path = "";
    if (leaves === 1) {
      path = "0";
    }
    let v = k;
    while (parent[v] > 0) {
      if (bits[v] === 0) {
        path = "0" + path;
      } else {
        path = "1" + path;
      }
      v = parent[v];
    }
    if (k > 0) {
      out += "\\n";
    }
    out += ut_scalar_at(letters, k);
    out += "=";
    out += path;
  }
  return out;
}`,
  python: `def table(text):
    size = ut_scalar_length(text)
    weight = [0] * (2 * size)
    parent = [0] * (2 * size)
    bits = [0] * (2 * size)
    letters = ""
    leaves = 0
    for i in range(size):
        c = ut_scalar_at(text, i)
        pos = 0
        while pos < leaves and ut_scalar_at(letters, pos) != c:
            pos += 1
        if pos == leaves:
            letters += c
            leaves += 1
        weight[pos] += 1
    for node in range(leaves, 2 * leaves - 1):
        for bit in range(2):
            best = -1
            for j in range(node):
                if parent[j] == 0 and (best < 0 or weight[j] < weight[best]):
                    best = j
            parent[best] = node
            bits[best] = bit
            weight[node] += weight[best]
    out = ""
    for k in range(leaves):
        path = ""
        if leaves == 1:
            path = "0"
        v = k
        while parent[v] > 0:
            if bits[v] == 0:
                path = "0" + path
            else:
                path = "1" + path
            v = parent[v]
        if k > 0:
            out += "\\n"
        out += ut_scalar_at(letters, k)
        out += "="
        out += path
    return out`,
  go: `func table(text string) string {
  size := ut_scalar_length(text)
  weight := make([]int, 2 * size)
  parent := make([]int, 2 * size)
  bits := make([]int, 2 * size)
  letters := ""
  leaves := 0
  for i := 0; i < size; i++ {
    c := ut_scalar_at(text, i)
    pos := 0
    for pos < leaves && ut_scalar_at(letters, pos) != c {
      pos++
    }
    if pos == leaves {
      letters += c
      leaves++
    }
    weight[pos]++
  }
  for node := leaves; node < 2 * leaves - 1; node++ {
    for bit := 0; bit < 2; bit++ {
      best := -1
      for j := 0; j < node; j++ {
        if parent[j] == 0 && (best < 0 || weight[j] < weight[best]) {
          best = j
        }
      }
      parent[best] = node
      bits[best] = bit
      weight[node] += weight[best]
    }
  }
  out := ""
  for k := 0; k < leaves; k++ {
    path := ""
    if leaves == 1 {
      path = "0"
    }
    v := k
    for parent[v] > 0 {
      if bits[v] == 0 {
        path = "0" + path
      } else {
        path = "1" + path
      }
      v = parent[v]
    }
    if k > 0 {
      out += "\\n"
    }
    out += ut_scalar_at(letters, k)
    out += "="
    out += path
  }
  return out
}`,
  rust: `fn table(text: &str) -> String {
  let size = ut_scalar_length(text);
  let mut weight = vec![0; (2 * size) as usize];
  let mut parent = vec![0; (2 * size) as usize];
  let mut bits = vec![0; (2 * size) as usize];
  let mut letters = String::new();
  let mut leaves = 0;
  for i in 0..size {
    let c = ut_scalar_at(text, i);
    let mut pos = 0;
    while pos < leaves && ut_scalar_at(&letters, pos) != c {
      pos += 1;
    }
    if pos == leaves {
      letters.push_str(&c);
      leaves += 1;
    }
    weight[pos as usize] += 1;
  }
  for node in leaves..2 * leaves - 1 {
    for bit in 0..2 {
      let mut best = -1;
      for j in 0..node {
        if parent[j as usize] == 0 && (best < 0 || weight[j as usize] < weight[best as usize]) {
          best = j;
        }
      }
      parent[best as usize] = node;
      bits[best as usize] = bit;
      weight[node as usize] += weight[best as usize];
    }
  }
  let mut out = String::new();
  for k in 0..leaves {
    let mut path = String::new();
    if leaves == 1 {
      path = String::from("0");
    }
    let mut v = k;
    while parent[v as usize] > 0 {
      if bits[v as usize] == 0 {
        path = format!("0{}", path);
      } else {
        path = format!("1{}", path);
      }
      v = parent[v as usize];
    }
    if k > 0 {
      out.push_str("\\n");
    }
    out.push_str(&ut_scalar_at(&letters, k));
    out.push_str("=");
    out.push_str(&path);
  }
  return out;
}`,
});
export const treeWalks = [fringe, huffman];
