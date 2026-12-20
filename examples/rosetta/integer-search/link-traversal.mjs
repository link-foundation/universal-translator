import { pack } from './packed.mjs';

// The arena is deliberately out of traversal order. Addresses are one-based.
const values = [7, 0, 9, 4, 2, 4];
const path = [4, 6, 2, 1, 5, 3];
const next = values.map((_, i) => path[path.indexOf(i + 1) + 1] ?? 0);
const previous = values.map((_, i) => path[path.indexOf(i + 1) - 1] ?? 0);
const forward = path.map((address) => values[address - 1]);
const backward = [...forward].reverse();

const walk = `while (address > 0) {
  tail = address;
  let place = 1;
  for (let i = 1; i < tail; i++) {
    place *= 10;
  }
  console.log(Math.trunc(values / place) % 10);
  address = Math.trunc(links / place) % 10;
}`;

// Access records by scanning the two columns in address order.
const scan = `while address > 0:
    tail = address
    data = ${pack(values, 10)}
    pointers = links
    position = 1
    while position < tail:
        data = data // 10
        pointers = pointers // 10
        position = position + 1
    value = data % 10
    print(value)
    address = pointers % 10`;

const js = `const values = ${pack(values, 10)};
let links = ${pack(next, 10)};
let tail = 0;
let address = 4;`;
const python = `links = ${pack(next, 10)}
address = 4
tail = 0`;

export const singleWalk = {
  pageid: 589,
  revision: 418476,
  expected: forward,
  js: `${js}
${walk}`,
  python: `${python}
${scan}`,
};
export const doubleWalk = {
  pageid: 2691,
  revision: 418487,
  expected: [...forward, ...backward],
  js: `${js}
${walk}
links = ${pack(previous, 10)};
address = tail;
${walk}`,
  python: `${python}
${scan}
links = ${pack(previous, 10)}
address = tail
${scan}`,
};

export const reversal = {
  pageid: 18521,
  revision: 420762,
  expected: backward,
  js: `${js}
let prior = 0;
while (address > 0) {
  let factor = 1;
  for (let k = 1; k < address; k++) {
    factor *= 10;
  }
  const following = Math.trunc(links / factor) % 10;
  links += (prior - following) * factor;
  prior = address;
  address = following;
}
address = prior;
${walk}`,
  // Build a fresh link column by prepending each visited node.
  python: `${python}
head = 0
result = 0
while address > 0:
    pointers = links
    field = head
    index = 1
    while index < address:
        field = field * 10
        pointers = pointers // 10
        index = index + 1
    result = result + field
    head = address
    address = pointers % 10
links = result
address = head
${scan}`,
};
