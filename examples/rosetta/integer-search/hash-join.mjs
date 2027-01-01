import { pack } from './packed.mjs';

// Name IDs in A and B are Jonah=5, Alan=2, Glory=7, Popeye=4.
// B row IDs 1..5 also identify Whales, Spiders, Ghosts, Zombies, Buffy.
// name % 4 is a perfect hash on these four names. Each bucket can hold
// two row IDs, enough for both Jonah and Alan.
const ages = [27, 18, 28, 18, 28];
const names = [5, 2, 7, 4, 2];
const characters = [5, 5, 2, 2, 7];

export const hashJoin = {
  pageid: 9802,
  revision: 417356,
  expected: [
    [27, 5, 5, 1],
    [27, 5, 5, 2],
    [18, 2, 2, 3],
    [18, 2, 2, 4],
    [28, 7, 7, 5],
    [28, 2, 2, 3],
    [28, 2, 2, 4],
  ].flat(),
  js: `function offset(key) {
  let slot = key % 4;
  let scale = 1;
  for (let i = 0; i < slot; i++) {
    scale = scale * 100;
  }
  return scale;
}
let characters = ${pack([...characters].reverse(), 10)};
let buckets = 0;
for (let row = 5; row > 0; row--) {
  let key = characters % 10;
  characters = Math.trunc(characters / 10);
  let place = offset(key);
  let old = Math.trunc(buckets / place) % 100;
  buckets = buckets + (old * 9 + row) * place;
}
let ages = ${pack(ages, 30)};
let names = ${pack(names, 10)};
for (let i = 0; i < 5; i++) {
  let name = names % 10;
  let matches = Math.trunc(buckets / offset(name)) % 100;
  while (matches > 0) {
    console.log(ages % 30);
    console.log(name);
    console.log(name);
    console.log(matches % 10);
    matches = Math.trunc(matches / 10);
  }
  ages = Math.trunc(ages / 30);
  names = Math.trunc(names / 10);
}`,
  python: `characters = ${pack([...characters].reverse(), 10)}
heads = 0
links = 0
place = 10000
row = 5
while row > 0:
    key = characters % 10
    characters = characters // 10
    slot = key % 4
    scale = 1
    while slot > 0:
        scale = scale * 10
        slot = slot - 1
    quotient = heads // scale
    previous = quotient % 10
    entry = previous * place
    links = links + entry
    old = previous * scale
    heads = heads - old
    entry = row * scale
    heads = heads + entry
    row = row - 1
    place = place // 10
ages = ${pack(ages, 30)}
names = ${pack(names, 10)}
while names > 0:
    key = names % 10
    names = names // 10
    age = ages % 30
    ages = ages // 30
    slot = key % 4
    scale = 1
    while slot > 0:
        scale = scale * 10
        slot = slot - 1
    quotient = heads // scale
    row = quotient % 10
    while row > 0:
        print(age)
        print(key)
        print(key)
        print(row)
        position = 1
        while row > 1:
            position = position * 10
            row = row - 1
        quotient = links // position
        row = quotient % 10`,
};
