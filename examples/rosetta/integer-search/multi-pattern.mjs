import { pack, lookup } from './packed.mjs';

const words = ['a', 'aa', 'abaa', 'abaaa', 'bb'];
const text = 'abaaabaa';
const bits = (s) =>
  pack(
    [...s].map((c) => Number(c === 'b')),
    2
  );
const states = [''];
for (const word of words) {
  for (let i = 1; i <= word.length; i++) {
    const prefix = word.slice(0, i);
    if (!states.includes(prefix)) {
      states.push(prefix);
    }
  }
}
// Compile the trie for this dictionary. Failure links jump to the
// longest proper suffix that is itself a prefix in the dictionary.
function find(s) {
  while (!states.includes(s)) {
    s = s.slice(1);
  }
  return states.indexOf(s);
}
const goto = (c) =>
  pack(
    states.map((s) => find(s + c)),
    10
  );
const suffix = pack(
  states.map((s) => find(s.slice(1))),
  10
);
const output = pack(
  states.map((s) => words.indexOf(s) + 1),
  10
);
const lengths = pack(
  states.map((s) => s.length),
  10
);
const expected = [];
for (let i = 0; i < text.length; i++) {
  for (let j = 0; j <= i; j++) {
    const id = words.indexOf(text.slice(j, i + 1));
    if (id >= 0) {
      expected.push(id + 1, j);
    }
  }
}
export const multiPattern = {
  pageid: 21117,
  revision: 420314,
  expected,
  js: `let input = ${bits(text)};
let state = 0;
for (let end = 1; end <= ${text.length}; end++) {
 let table = ${goto('a')};
 if (input % 2 === 1) { table = ${goto('b')}; }
 input = Math.trunc(input / 2);
 for (let k = 0; k < state; k++) { table = Math.trunc(table / 10); }
 state = table % 10;
 let cursor = state;
 while (cursor > 0) {
  let slot = 1;
  for (let i = 0; i < cursor; i++) { slot *= 10; }
  const id = Math.trunc(${output} / slot) % 10;
  if (id > 0) {
   const size = Math.trunc(${lengths} / slot) % 10;
   console.log(id);
   console.log(end - size);
  }
  cursor = Math.trunc(${suffix} / slot) % 10;
 }
}`,
  python: `end = 1
while end <= ${text.length}:
    index = 0
    while index < ${words.length}:
        packed = 0
        ${lookup(
          'index',
          words
            .slice()
            .reverse()
            .map((s) => s.length)
        ).replaceAll('\n', '\n        ')}
        start = end - packed
        minus = 0 - 1
        if start > minus:
            sample = ${bits(text)}
            skip = 0
            while skip < start:
                sample = sample // 2
                skip = skip + 1
            size = packed
            ${lookup('index', words.slice().reverse().map(bits)).replaceAll('\n', '\n            ')}
            ok = 1
            while size > 0:
                bit = sample % 2
                required = packed % 2
                if bit != required:
                    ok = 0
                sample = sample // 2
                packed = packed // 2
                size = size - 1
            if ok == 1:
                id = 5 - index
                print(id)
                print(start)
        index = index + 1
    end = end + 1`,
};
