import { pack } from './packed.mjs';

const digits = [...'eertree'].map((c) => ' ert'.indexOf(c));
const data = pack(digits, 10);
// Each row is the new palindrome, its inner parent and suffix link.
// Root 0 is the empty string and root -1 precedes the singletons.
const rows = [
  [1, -1, 0],
  [2, -1, 0],
  [3, -1, 0],
  [11, 0, 1],
  [232, 3, 2],
  [12321, 232, 1],
  [1123211, 12321, 11],
];

export const palindromeTree = {
  pageid: 11509,
  revision: 418490,
  expected: rows.flat(),
  js: `let stream = ${data};
let prefix = 0;
let lengths = 0;
let links = 0;
let place = 1;
for (let end = 1; end <= 7; end++) {
  prefix = prefix * 10 + stream % 10;
  stream = Math.trunc(stream / 10);
  let largest = 0;
  let previous = 0;
  let reverse = 0;
  let digits = prefix;
  let modulus = 1;
  for (let size = 1; size <= end; size++) {
    reverse = 10 * reverse + digits % 10;
    digits = Math.trunc(digits / 10);
    modulus *= 10;
    if (prefix % modulus === reverse) {
      previous = largest;
      largest = size;
    }
  }
  lengths += largest * place;
  links += previous * place;
  place *= 8;
}
let scale = 1;
for (let size = 1; size <= 7; size++) {
  scale *= 10;
  let incoming = ${data};
  let history = 0;
  let nodes = lengths;
  let suffixes = links;
  while (nodes > 0) {
    history = history * 10 + incoming % 10;
    if (nodes % 8 === size) {
      const label = history % scale;
      let parent = Math.trunc((label % Math.trunc(scale / 10)) / 10);
      if (size === 1) {
        parent = 0 - 1;
      }
      let low = 1;
      let span = suffixes % 8;
      while (span > 0) {
        low *= 10;
        span--;
      }
      console.log(label);
      console.log(parent);
      console.log(label % low);
    }
    incoming = Math.trunc(incoming / 10);
    nodes = Math.trunc(nodes / 8);
    suffixes = Math.trunc(suffixes / 8);
  }
}`,
  python: `width = 1
scale = 1
while width <= 7:
    scale = scale * 10
    start = 0
    source = ${data}
    stop = 8 - width
    while start < stop:
        word = source % scale
        value = word
        reverse = 0
        while value > 0:
            digit = value % 10
            shift = reverse * 10
            reverse = shift + digit
            value = value // 10
        if word == reverse:
            prior = ${data}
            fresh = 1
            index = 0
            while index < start:
                earlier = prior % scale
                if earlier == word:
                    fresh = 0
                prior = prior // 10
                index = index + 1
            if fresh == 1:
                high = scale // 10
                rest = word % high
                parent = rest // 10
                if width == 1:
                    parent = 0 - 1
                border = 0
                power = 10
                while power < scale:
                    divisor = scale // power
                    left = word // divisor
                    right = word % power
                    if left == right:
                        border = left
                    power = power * 10
                print(word)
                print(parent)
                print(border)
        start = start + 1
        source = source // 10
    width = width + 1`,
};
