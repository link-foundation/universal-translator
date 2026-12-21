import { pack } from './packed.mjs';
// Four-vertex blossom with an initial matching of one edge.
// The other two vertices are the roots of the alternating forest.
export function flower(stem) {
  const edges = [12, 13, 23, stem * 10 + 4];
  const graph = pack(edges, 100);
  return {
    pageid: 21136,
    revision: 420679,
    expected: [2, 10 + 5 - stem, stem * 10 + 4],
    js: `let edges = ${graph};
let matched = 23;
let left = Math.trunc(matched / 10);
let right = matched % 10;
let root = 1;
let exposed = 4;
let scan = edges;
let odd = 0;
let even = 0;
let base = 0;
while (scan > 0) {
  let edge = scan % 100;
  scan = Math.trunc(scan / 100);
  let u = Math.trunc(edge / 10);
  let v = edge % 10;
  if (u === root) {
    if (v === even) { base = root; }
    if (odd === 0) {
      if (v === left) {
        odd = left;
        even = right;
      }
      if (v === right) {
        odd = right;
        even = left;
      }
    }
  }
}
let contracted = 0;
let port = 0;
if (base > 0) {
  scan = edges;
  while (scan > 0) {
    let candidate = scan % 100;
    scan = Math.trunc(scan / 100);
    let start = Math.trunc(candidate / 10);
    let finish = candidate % 10;
    let a = start;
    let b = finish;
    if (a === odd) { a = base; }
    if (a === even) { a = base; }
    if (b === odd) { b = base; }
    if (b === even) { b = base; }
    if (a !== b) {
      contracted = a * 10 + b;
      port = start;
    }
  }
}
let count = 1;
let extra = 0;
if (contracted === root * 10 + exposed) {
  let partner = left + right - port;
  matched = root * 10 + partner;
  extra = port * 10 + exposed;
  count++;
}
console.log(count);
console.log(matched);
console.log(extra);`,
    python: `edges = ${graph}
best = 1
answer = 23
other = 0
while edges > 0:
    edge = edges % 100
    edges = edges // 100
    a = edge // 10
    b = edge % 10
    rest = edges
    while rest > 0:
        second = rest % 100
        rest = rest // 100
        x = second // 10
        y = second % 10
        if a != x:
            if a != y:
                if b != x:
                    if b != y:
                        answer = edge
                        other = second
                        best = 2
print(best)
print(answer)
print(other)`,
  };
}
export const blossom = flower(2);
