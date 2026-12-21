import { pack } from './packed.mjs';
// Distinct keys 1..7 double as node handles. The two packed fields
// have one octal digit per handle and use zero for the null link.
export function linkedTree(order) {
  const links = (step) =>
    pack(
      Array.from({ length: 8 }, (_, id) =>
        id ? (order[order.indexOf(id) + step] ?? 0) : 0
      ),
      8
    );
  const sorted = order.slice().sort((a, b) => a - b);
  return {
    pageid: 10068,
    revision: 414509,
    expected: [...sorted, ...sorted.reverse()],
    js: `let prev = ${links(-1)};
let next = ${links(1)};
let root = 0;
let node = ${order[0]};
while (node > 0) {
  let slot = 1;
  for (let i = 0; i < node; i++) { slot *= 8; }
  let rest = Math.trunc(next / slot) % 8;
  next -= rest * slot;
  prev -= Math.trunc(prev / slot) % 8 * slot;
  let parent = root;
  if (root === 0) { root = node; }
  while (parent > 0) {
    let place = 1;
    for (let j = 0; j < parent; j++) { place *= 8; }
    let child = 0;
    if (node < parent) {
      child = Math.trunc(prev / place) % 8;
      if (child === 0) { prev += node * place; }
    }
    if (node > parent) {
      child = Math.trunc(next / place) % 8;
      if (child === 0) { next += node * place; }
    }
    parent = child;
  }
  node = rest;
}
let stack = 0;
let head = 0;
let tail = 0;
let last = 0;
node = root;
for (let visit = 0; visit < 7; visit++) {
  while (node > 0) {
    stack = stack * 8 + node;
    let branch = 1;
    for (let k = 0; k < node; k++) { branch *= 8; }
    node = Math.trunc(prev / branch) % 8;
  }
  let item = stack % 8;
  stack = Math.trunc(stack / 8);
  let unit = 1;
  for (let m = 0; m < item; m++) { unit *= 8; }
  node = Math.trunc(next / unit) % 8;
  next -= node * unit;
  prev += (tail - Math.trunc(prev / unit) % 8) * unit;
  if (tail === 0) { head = item; }
  next += item * last;
  tail = item;
  last = unit;
}
node = head;
for (let direction = 0; direction < 2; direction++) {
  let field = next;
  if (direction === 1) {
    node = tail;
    field = prev;
  }
  while (node > 0) {
    console.log(node);
    let scale = 1;
    for (let n = 0; n < node; n++) { scale *= 8; }
    node = Math.trunc(field / scale) % 8;
  }
}`,
    python: fromTail(order, links),
  };
}
function fromTail(order, links) {
  return `left = ${links(-1)}
right = ${links(1)}
node = ${order.at(-1)}
cursor = 0
while node > 0:
    unit = 1
    i = node
    while i > 0:
        unit = unit * 8
        i = i - 1
    field = left // unit
    rest = field % 8
    value = rest * unit
    left = left - value
    field = right // unit
    old = field % 8
    value = old * unit
    right = right - value
    while cursor > 0:
        scale = 1
        i = cursor
        while i > 0:
            scale = scale * 8
            i = i - 1
        field = right
        if node < cursor:
            field = left
        quotient = field // scale
        child = quotient % 8
        if child == 0:
            add = node * scale
            if node < cursor:
                left = left + add
            if node > cursor:
                right = right + add
        cursor = child
    cursor = ${order.at(-1)}
    node = rest
stack = 0
tail = 0
last = 0
count = 0
while count < 7:
    while cursor > 0:
        shift = stack * 8
        stack = shift + cursor
        field = left
        while cursor > 0:
            field = field // 8
            cursor = cursor - 1
        cursor = field % 8
    node = stack % 8
    stack = stack // 8
    print(node)
    scale = 1
    i = node
    while i > 0:
        scale = scale * 8
        i = i - 1
    field = right // scale
    cursor = field % 8
    value = cursor * scale
    right = right - value
    add = node * last
    right = right + add
    field = left // scale
    old = field % 8
    diff = tail - old
    delta = diff * scale
    left = left + delta
    tail = node
    last = scale
    count = count + 1
while tail > 0:
    print(tail)
    field = left
    while tail > 0:
        field = field // 8
        tail = tail - 1
    tail = field % 8`;
}
export const relink = linkedTree([4, 2, 6, 3, 7, 5, 1]);
