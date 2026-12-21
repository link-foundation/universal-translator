import { pack } from './packed.mjs';

// Each node opens with its ID and ends with a zero after its children.
const nest = [1, 2, 3, 0, 4, 0, 5, 0, 0, 6, 7, 0, 0, 0];
const indent = [0, 1, 1, 2, 2, 3, 2, 4, 2, 5, 1, 6, 2, 7];
const names = nest.filter(Boolean);
const shape = nest.map((x) => Number(x !== 0));

export const treeForms = {
  pageid: 12597,
  revision: 417691,
  expected: [...nest, ...indent, ...nest, 1],
  // Read low bits first, keeping a sentinel bit above the last close.
  js: `const tree = ${pack([...shape, 1], 2)};
const labels = ${pack(names, 10)};
let bits = tree;
let data = labels;
let depth = 0;
let levels = 0;
let nodes = 0;
let power = 1;
while (bits > 1) {
  const opening = bits % 2;
  bits = Math.trunc(bits / 2);
  if (opening === 1) {
    const name = data % 10;
    data = Math.trunc(data / 10);
    console.log(name);
    levels += depth * power;
    nodes += name * power;
    power *= 10;
    depth++;
  }
  if (opening === 0) {
    console.log(0);
    depth--;
  }
}
let result = 0;
let marker = 1;
let values = 0;
let factor = 1;
while (nodes > 0) {
  const level = levels % 10;
  const value = nodes % 10;
  console.log(level);
  console.log(value);
  levels = Math.trunc(levels / 10);
  nodes = Math.trunc(nodes / 10);
  while (depth > level) {
    marker *= 2;
    depth--;
  }
  result += marker;
  marker *= 2;
  depth++;
  values += value * factor;
  factor *= 10;
}
while (depth > 0) {
  marker *= 2;
  depth--;
}
result += marker;
let same = 0;
if (result === tree) {
  if (values === labels) {
    same = 1;
  }
}
while (result > 1) {
  const token = result % 2;
  let id = 0;
  if (token === 1) {
    id = values % 10;
    values = Math.trunc(values / 10);
  }
  console.log(id);
  result = Math.trunc(result / 2);
}
console.log(same);`,
  // Read the most significant bits first, and rebuild left to right
  // by shifting in opening and closing bits.
  python: `shape = ${pack([...shape].reverse(), 2)}
names = ${pack([...names].reverse(), 10)}
bits = shape
labels = names
mask = 1
while mask <= shape:
    mask = mask * 2
mask = mask // 2
digit = 1
while digit <= names:
    digit = digit * 10
height = 0
levels = 0
nodes = 0
zero = 0
while mask > 0:
    if bits < mask:
        print(zero)
        height = height - 1
    if mask <= bits:
        bits = bits - mask
        digit = digit // 10
        label = labels // digit
        labels = labels % digit
        print(label)
        levels = levels * 10
        levels = levels + height
        nodes = nodes * 10
        nodes = nodes + label
        height = height + 1
    mask = mask // 2
weight = 1
while weight <= nodes:
    weight = weight * 10
result = 0
values = 0
while weight > 1:
    weight = weight // 10
    level = levels // weight
    levels = levels % weight
    name = nodes // weight
    nodes = nodes % weight
    print(level)
    print(name)
    count = height - level
    while count > 0:
        result = result * 2
        count = count - 1
    result = result * 2
    result = result + 1
    height = level + 1
    values = values * 10
    values = values + name
while height > 0:
    result = result * 2
    height = height - 1
same = 0
if result == shape:
    if values == names:
        same = 1
place = 1
while place <= values:
    place = place * 10
power = 1
while power <= result:
    power = power * 2
while power > 1:
    power = power // 2
    value = 0
    if power <= result:
        result = result - power
        place = place // 10
        value = values // place
        values = values % place
    print(value)
print(same)`,
};
