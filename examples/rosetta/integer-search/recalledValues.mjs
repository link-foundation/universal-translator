// Three two-digit assignments. The current cell and its undo stack
// are deliberately kept separate from the cursor used for display.
export const recalledValues = {
  pageid: 7342,
  revision: 417366,
  expected: [18, 42, 73, 73, 42, 18],
  js: `let assignments = 734218;
let history = 0;
let current = 0;
let count = 0;
while (count < 3) {
  history = history * 100 + current;
  current = assignments % 100;
  assignments = Math.trunc(assignments / 100);
  count++;
}
let cursor = history * 100 + current;
let scale = 10000;
while (scale > 0) {
  console.log(Math.trunc(cursor / scale) % 100);
  scale = Math.trunc(scale / 100);
}
while (count > 0) {
  console.log(current);
  current = history % 100;
  history = Math.trunc(history / 100);
  count--;
}`,
  python: `inputs = 184273
place = 10000
log = 0
weight = 1
while place > 0:
    part = inputs // place
    value = part % 100
    slot = value * weight
    log = log + slot
    weight = weight * 100
    place = place // 100
scan = log
index = 0
while index < 3:
    entry = scan % 100
    print(entry)
    scan = scan // 100
    index = index + 1
while weight > 1:
    weight = weight // 100
    prefix = log // weight
    recalled = prefix % 100
    print(recalled)`,
};
