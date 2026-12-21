import { pack } from './packed.mjs';

const graphs = [
  [[1], [2], [0]],
  [[1, 6], [2], [0, 3], [4], [2, 5], [0], [4]],
];

function edges(graph) {
  const starts = [];
  const ends = [];
  for (const [vertex, list] of graph.entries()) {
    for (const target of list) {
      starts.push(vertex);
      ends.push(target);
    }
  }
  return [starts.length, pack(starts, 7), pack(ends, 7)];
}
function queue(graph, index) {
  return pack(
    graph.map((list) => (list[index] ?? -1) + 1),
    8
  );
}
const [size, a, b] = edges(graphs[0]);
const [longer, c, d] = edges(graphs[1]);

// The two pinned directed graphs have at most 10 edges and 7 vertices.
// A trail of 11 vertex numbers (including the starting zero) fits a
// signed 32-bit word. Track depth explicitly to retain all zeroes.
export const eulerCircuit = {
  pageid: 20729,
  revision: 420447,
  expected: [0, 1, 2, 0, 0, 1, 2, 0, 6, 4, 2, 3, 4, 5, 0],
  js: `for (let graph = 0; graph < 2; graph++) {
  let edges = ${size};
  let origins = ${a};
  let to = ${b};
  if (graph === 1) {
    edges = ${longer};
    origins = ${c};
    to = ${d};
  }
  let used = 0;
  let trail = 0;
  let depth = 1;
  let circuit = 0;
  let count = 0;
  while (depth > 0) {
    const current = trail % 7;
    let chosen = 0;
    let target = 0;
    let bit = 1;
    let start = origins;
    let end = to;
    for (let i = 0; i < edges; i++) {
      if (chosen === 0 && start % 7 === current && Math.trunc(used / bit) % 2 === 0) {
        chosen = bit;
        target = end % 7;
      }
      start = Math.trunc(start / 7);
      end = Math.trunc(end / 7);
      bit *= 2;
    }
    if (chosen === 0) {
      circuit = circuit * 7 + current;
      count++;
      depth--;
      trail = Math.trunc(trail / 7);
    }
    if (chosen > 0) {
      used += chosen;
      trail = trail * 7 + target;
      depth++;
    }
  }
  while (count > 0) {
    console.log(circuit % 7);
    circuit = Math.trunc(circuit / 7);
    count--;
  }
}`,
  python: `graph = 0
while graph < 2:
    front = ${queue(graphs[0], 0)}
    back = 0
    if graph == 1:
        front = ${queue(graphs[1], 0)}
        back = ${queue(graphs[1], 1)}
    depth = 1
    trail = 0
    answer = 0
    count = 0
    while depth > 0:
        vertex = trail % 7
        scale = 1
        index = 0
        while index < vertex:
            scale = scale * 8
            index = index + 1
        above = front // scale
        first = above % 8
        if first > 0:
            rest = back // scale
            second = rest % 8
            change = second - first
            offset = change * scale
            front = front + offset
            moved = second * scale
            back = back - moved
            target = first - 1
            base = trail * 7
            trail = base + target
            depth = depth + 1
        if first == 0:
            trail = trail // 7
            depth = depth - 1
            high = answer * 7
            answer = high + vertex
            count = count + 1
    while count > 0:
        digit = answer % 7
        print(digit)
        answer = answer // 7
        count = count - 1
    graph = graph + 1`,
};
