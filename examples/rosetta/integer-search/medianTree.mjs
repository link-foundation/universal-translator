// An implicit median tree for subsets of keys 1..30. The lowest
// occupied level is red unless it is the root. Reconstruct the
// children on demand from the size of their parent's interval.
function snapshot(keys) {
  const ordered = [...keys].sort((a, b) => a - b);
  const redDepth = Math.floor(Math.log2(keys.size));
  const rows = [];
  function visit(items, depth) {
    if (!items.length) {
      return 1;
    }
    const root = Math.floor(items.length / 2);
    const left = visit(items.slice(0, root), depth + 1);
    const red = depth !== 0 && depth === redDepth;
    rows.push(items[root], Number(red));
    const right = visit(items.slice(root + 1), depth + 1);
    if (left !== right) {
      throw new Error('Unequal black heights');
    }
    return left + Number(!red);
  }
  visit(ordered, 0);
  return rows;
}
function reference() {
  const keys = new Set();
  const order = [];
  let value = 1;
  for (let i = 0; i < 30; i++) {
    value = (value * 3) % 31;
    order.push(value);
    keys.add(value);
    snapshot(keys);
  }
  const first = snapshot(keys);
  for (const key of order.slice(0, 15)) {
    keys.delete(key);
    snapshot(keys);
  }
  return [...first, ...snapshot(keys)];
}
export const medianTree = {
  pageid: 14290,
  revision: 420452,
  expected: reference(),
  js: `let bits = 0;
let size = 0;
let key = 1;
for (let event = 1; event <= 45; event++) {
  key = key * 3 % 31;
  let mask = 1;
  for (let position = 1; position < key; position++) { mask *= 2; }
  let occupied = Math.trunc(bits / mask) % 2;
  if (event <= 30) {
    if (occupied === 0) {
      bits += mask;
      size++;
    }
  }
  if (event > 30) {
    if (occupied === 1) {
      bits -= mask;
      size--;
    }
  }
  let last = 0;
  let levels = size;
  while (levels > 1) {
    last++;
    levels = Math.trunc(levels / 2);
  }
  let show = 0;
  if (event === 30) { show = 1; }
  if (event === 45) { show = 1; }
  let stack = 0;
  let ancestry = 0;
  let depth = 0;
  let width = size;
  let pending = bits;
  let value = 1;
  while (pending > 0) {
    while (width > 0) {
      stack = stack * 32 + width;
      ancestry = ancestry * 5 + depth;
      depth++;
      width = Math.trunc(width / 2);
    }
    width = stack % 32;
    stack = Math.trunc(stack / 32);
    depth = ancestry % 5;
    ancestry = Math.trunc(ancestry / 5);
    while (pending % 2 === 0) {
      pending = Math.trunc(pending / 2);
      value++;
    }
    let red = 0;
    if (depth > 0) {
      if (depth === last) { red = 1; }
    }
    if (show === 1) {
      console.log(value);
      console.log(red);
    }
    pending = Math.trunc(pending / 2);
    value++;
    width = width - 1 - Math.trunc(width / 2);
    depth++;
  }
}`,
  python: `keys = 0
count = 0
seed = 1
step = 1
while step <= 45:
    product = seed * 3
    seed = product % 31
    bit = 1
    pos = seed
    while pos > 1:
        bit = bit * 2
        pos = pos - 1
    prefix = keys // bit
    used = prefix % 2
    if step <= 30:
        if used == 0:
            keys = keys + bit
            count = count + 1
    if step > 30:
        if used == 1:
            keys = keys - bit
            count = count - 1
    display = 0
    if step == 30:
        display = 1
    if step == 45:
        display = 1
    if display == 1:
        power = 1
        limit = 0
        while power <= count:
            power = power * 2
            limit = limit + 1
        rank = 0
        current = 1
        rest = keys
        while rest > 0:
            flag = rest % 2
            if flag == 1:
                lo = 0
                hi = count
                level = 0
                searching = 1
                while searching == 1:
                    sum = lo + hi
                    mid = sum // 2
                    level = level + 1
                    if rank < mid:
                        hi = mid
                    if rank > mid:
                        lo = mid + 1
                    if rank == mid:
                        searching = 0
                print(current)
                color = 0
                if level == limit:
                    if level > 1:
                        color = 1
                print(color)
                rank = rank + 1
            rest = rest // 2
            current = current + 1
    step = step + 1`,
};
