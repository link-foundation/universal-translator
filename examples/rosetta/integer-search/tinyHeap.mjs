// Distinct single-digit keys in two heaps sharing three node slots.
// A single degree-one root is the largest possible tree after ExtractMin.
export const tinyHeap = {
  pageid: 11676,
  revision: 413484,
  expected: [7, 4, 2, 2, 2, 7, 4, 1, 1, 1, 0],
  js: `let commands = 87654321;
let inserts = 247;
let roots = 0;
let other = 0;
let child = 0;
while (commands > 0) {
  let op = commands % 10;
  commands = Math.trunc(commands / 10);
  if (op < 4) {
    if (op === 3) {
      other = roots;
      roots = 0;
    }
    roots = roots * 10 + inserts % 10;
    inserts = Math.trunc(inserts / 10);
  }
  if (op === 4) {
    roots = other * 10 + roots;
    other = 0;
  }
  if (op === 6) {
    let lower = 1;
    if (lower < child) {
      child = lower;
      if (child < roots) {
        roots = roots * 10 + child;
        child = 0;
      }
    }
  }
  let pending = roots;
  let best = 10;
  let others = 0;
  while (pending > 0) {
    let key = pending % 10;
    pending = Math.trunc(pending / 10);
    if (op === 7) {
      if (key === 4) { key = 0; }
    }
    if (key < best) {
      let swap = best;
      best = key;
      key = swap;
    }
    if (key < 10) { others = others * 10 + key; }
  }
  if (best > 0) { console.log(best); }
  if (op === 7) { op = 5; }
  if (op === 8) { op = 5; }
  if (op === 5) {
    roots = others;
    if (child > 0) {
      roots = roots * 10 + child;
      child = 0;
    }
    if (roots > 9) {
      let first = roots % 10;
      let second = Math.trunc(roots / 10);
      roots = first;
      child = second;
      if (second < first) {
        roots = second;
        child = first;
      }
      console.log(child);
    }
    console.log(roots);
  }
}`,
  python: `left = 0
right = 0
data = 247
least = 10
while data > 0:
    key = data % 10
    data = data // 10
    if data > 0:
        shift = left * 10
        left = shift + key
    if data == 0:
        right = key
        least = 10
    if key < least:
        least = key
    print(least)
prefix = right * 100
roots = prefix + left
right = 0
minimum = 10
position = 1
scale = 1
items = roots
while items > 0:
    key = items % 10
    if key < minimum:
        minimum = key
        position = scale
    items = items // 10
    scale = scale * 10
print(minimum)
print(minimum)
part = roots // position
high = part // 10
low = roots % position
before = high * position
pair = before + low
parent = pair // 10
child = pair % 10
if child < parent:
    swap = parent
    parent = child
    child = swap
print(child)
print(parent)
decrease = 1
if decrease < child:
    child = decrease
if child < parent:
    shift = child * 10
    roots = shift + parent
    child = 0
best = roots // 10
print(best)
target = 4
candidate = roots % 10
if candidate == target:
    roots = roots - candidate
    roots = roots // 10
print(roots)
print(roots)
roots = roots // 10
print(roots)`,
};
