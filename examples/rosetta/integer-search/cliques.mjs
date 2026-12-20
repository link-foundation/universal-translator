// Intern string vertex names as bit positions. The pinned sample is
// regular, so every vertex tied for pivot has the same degree.
const edges = [
  'ab',
  'ba',
  'ac',
  'ca',
  'bc',
  'cb',
  'de',
  'ed',
  'df',
  'fd',
  'ef',
  'fe',
];
const graph = new Map();
for (const [a, b] of edges) {
  if (!graph.has(a)) {
    graph.set(a, new Set());
  }
  graph.get(a).add(b);
}
const vertices = [...graph.keys()].sort();
const masks = vertices.map((v) =>
  [...graph.get(v)].reduce((mask, w) => mask + 2 ** vertices.indexOf(w), 0)
);
const adjacency = (variable) =>
  masks
    .map((mask, i) => `if (${variable} === ${2 ** i}) { adjacent = ${mask}; }`)
    .join('\n  ');

export const cliques = {
  pageid: 20805,
  revision: 419673,
  expected: [7, 56],
  js: `let r = 0;
let p = 63;
let x = 0;
let history = 0;
let pending = 0;
let excluded = 0;
let depth = 0;
let active = 1;
while (active === 1) {
  let pivot = 1;
  let union = p + x;
  if (union === 0) {
    if (depth > 2) { console.log(r); }
  }
  while (union > 0) {
    if (union % 2 === 1) { union = 0; }
    if (union > 0) {
      pivot *= 2;
      union = Math.trunc(union / 2);
    }
  }
  let adjacent = 0;
  ${adjacency('pivot')}
  let choice = 0;
  for (let bit = 1; bit < 64; bit *= 2) {
    if (Math.trunc(p / bit) % 2 === 1) {
      if (Math.trunc(adjacent / bit) % 2 === 0) {
        if (choice === 0) { choice = bit; }
      }
    }
  }
  if (choice === 0) {
    if (depth === 0) { active = 0; }
    if (depth > 0) {
      r = history % 64;
      p = pending % 64;
      x = excluded % 64;
      history = Math.trunc(history / 64);
      pending = Math.trunc(pending / 64);
      excluded = Math.trunc(excluded / 64);
      depth--;
    }
  }
  if (choice > 0) {
    history = history * 64 + r;
    pending = pending * 64 + p - choice;
    excluded = excluded * 64 + x + choice;
    r += choice;
    depth++;
    ${adjacency('choice')}
    let candidates = 0;
    let blocked = 0;
    for (let unit = 1; unit < 64; unit *= 2) {
      if (Math.trunc(adjacent / unit) % 2 === 1) {
        candidates += Math.trunc(p / unit) % 2 * unit;
        blocked += Math.trunc(x / unit) % 2 * unit;
      }
    }
    p = candidates;
    x = blocked;
  }
}`,
  python: `subset = 1
while subset < 64:
    vertex = 1
    count = 0
    valid = 1
    while vertex < 64:
        adjacent = 0
        ${masks
          .map(
            (mask, i) => `if vertex == ${2 ** i}:
            adjacent = ${mask}`
          )
          .join('\n        ')}
        allowed = adjacent + vertex
        candidate = subset
        covers = 1
        while candidate > 0:
            needed = candidate % 2
            available = allowed % 2
            if needed > available:
                covers = 0
            candidate = candidate // 2
            allowed = allowed // 2
        scaled = subset // vertex
        present = scaled % 2
        count = count + present
        if covers != present:
            valid = 0
        vertex = vertex * 2
    if valid == 1:
        if count > 2:
            print(subset)
    subset = subset + 1`,
};
