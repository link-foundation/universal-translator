import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// Each input lists the original ordered edges, including reversed
// edges. Colour labels are the expected first-fit assignments.
const graphs = [
  [0, [1, 2, 3, 1], ['01', '12', '20']],
  [
    1,
    [1, 1, 1, 1, 2, 2, 2, 2],
    ['16', '17', '18', '25', '27', '28', '35', '36', '38', '45', '46', '47'],
  ],
  [
    1,
    [1, 1, 2, 2, 3, 3, 4, 4],
    ['14', '16', '18', '32', '36', '38', '52', '54', '58', '72', '74', '76'],
  ],
  [
    1,
    [1, 1, 1, 1, 2, 2, 2, 2],
    ['16', '71', '81', '52', '27', '28', '35', '63', '38', '45', '46', '47'],
  ],
];
// Store one bit per undirected pair in lower triangular order.
const inputs = graphs.map(([offset, colours, edges]) => {
  const flags = [];
  const rows = [];
  for (let i = 0; i < colours.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = i + offset;
      const b = j + offset;
      const present = edges.includes(`${a}${b}`) || edges.includes(`${b}${a}`);
      flags.push(Number(present));
      if (present) {
        rows.push(b, a, colours[j], colours[i]);
      }
    }
  }
  return {
    word: pack(flags, 2),
    rows: [colours.length, edges.length, Math.max(...colours), ...rows],
  };
});
const words = inputs.map((input) => input.word);
export const colouring = {
  pageid: 12781,
  narrowRocqState: true,
  revision: 417344,
  expected: inputs.flatMap((input) => input.rows),
  // Choose the least colour that none of the earlier neighbours uses.
  js: `for (let sample = 0; sample < 4; sample++) {
  let packed = 0;
${indent(select('sample', words))}
  let nodes = 8;
  let offset = 1;
  if (sample === 0) {
    nodes = 4;
    offset = 0;
  }
  let edges = 0;
  let used = 0;
  let rest = packed;
  let assignment = 0;
  let scale = 1;
  for (let i = 0; i < nodes; i++) {
    let candidate = 1;
    let valid = 0;
    while (valid === 0) {
      valid = 1;
      let colours = assignment;
      let mask = rest;
      for (let j = 0; j < i; j++) {
        if (mask % 2 === 1) {
          if (candidate === 1) {
            edges++;
          }
          if (colours % 10 === candidate) {
            valid = 0;
          }
        }
        mask = Math.trunc(mask / 2);
        colours = Math.trunc(colours / 10);
      }
      if (valid === 0) {
        candidate++;
      } else {
        rest = mask;
      }
    }
    assignment += candidate * scale;
    scale *= 10;
    if (candidate > used) {
      used = candidate;
    }
  }
  console.log(nodes);
  console.log(edges);
  console.log(used);
  let current = assignment;
  for (let high = 0; high < nodes; high++) {
    let prior = assignment;
    for (let low = 0; low < high; low++) {
      if (packed % 2 === 1) {
        console.log(low + offset);
        console.log(high + offset);
        console.log(prior % 10);
        console.log(current % 10);
      }
      prior = Math.trunc(prior / 10);
      packed = Math.trunc(packed / 2);
    }
    current = Math.trunc(current / 10);
  }
}`,
  // Build a maximal independent set for each colour by scanning the
  // uncoloured vertices in increasing order.
  python: `sample = 0
while sample < 4:
${indent(lookup('sample', words))}
    offset = 1
    nodes = 8
    if sample == 0:
        offset = 0
        nodes = 4
    mask = packed
    edges = 0
    while mask > 0:
        bit = mask % 2
        edges = edges + bit
        mask = mask // 2
    remaining = nodes
    assignment = 0
    used = 0
    while remaining > 0:
        used = used + 1
        mask = packed
        i = 0
        place = 1
        while i < nodes:
            previous = assignment // place
            blocked = previous % 10
            prior = assignment
            j = 0
            while j < i:
                neighbour = mask % 2
                if neighbour == 1:
                    label = prior % 10
                    if label == used:
                        blocked = 1
                mask = mask // 2
                prior = prior // 10
                j = j + 1
            if blocked == 0:
                value = place * used
                assignment = assignment + value
                remaining = remaining - 1
            place = place * 10
            i = i + 1
    print(nodes)
    print(edges)
    print(used)
    high = offset
    limit = offset + nodes
    current = assignment
    while high < limit:
        low = offset
        prior = assignment
        while low < high:
            present = packed % 2
            if present == 1:
                print(low)
                print(high)
                left = prior % 10
                right = current % 10
                print(left)
                print(right)
            prior = prior // 10
            packed = packed // 2
            low = low + 1
        current = current // 10
        high = high + 1
    sample = sample + 1`,
};
