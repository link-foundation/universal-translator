import { pack } from './packed.mjs';

const letters = [...'banana$'].map((s) => ' abn$'.indexOf(s));
// Parent path, edge label, leaf number (zero for a branch).
const edges = [
  [0, 2131314, 1],
  [0, 1, 0],
  [1, 31, 0],
  [131, 314, 2],
  [0, 31, 0],
  [31, 314, 3],
  [131, 4, 4],
  [31, 4, 5],
  [1, 4, 6],
  [0, 4, 7],
];
export const suffixEdges = {
  pageid: 9548,
  revision: 414528,
  expected: edges.flat(),
  js: `let suffix = ${pack(letters, 10)};
for (let index = 1; index <= 7; index++) {
  let parent = 0;
  let path = 0;
  let label = 0;
  let mask = 1;
  let rest = suffix;
  while (rest > 0) {
    const digit = rest % 10;
    rest = Math.trunc(rest / 10);
    mask *= 10;
    path = path * 10 + digit;
    label = label * 10 + digit;
    let branch = 0;
    let fresh = 1;
    let leaf = 0;
    if (rest === 0) {
      leaf = index;
      branch = 1;
    }
    let other = ${pack(letters, 10)};
    for (let j = 1; j <= 7; j++) {
      if (other % mask === suffix % mask) {
        if (j < index) {
          fresh = 0;
        }
        if (Math.trunc(other / mask) % 10 !== rest % 10) {
          branch = 1;
        }
      }
      other = Math.trunc(other / 10);
    }
    if (branch === 1) {
      if (fresh === 1) {
        console.log(parent);
        console.log(label);
        console.log(leaf);
      }
      parent = path;
      label = 0;
    }
  }
  suffix = Math.trunc(suffix / 10);
}`,
  python: `data = ${pack(letters, 10)}
suffix = data
i = 1
while i <= 7:
    other = data
    shared = 0
    forks = 0
    j = 1
    while j <= 7:
        x = suffix
        y = other
        length = 0
        marker = 1
        limit = 1
        while limit > 0:
            limit = 0
            if x > 0:
                a = x % 10
                b = y % 10
                if a == b:
                    length = length + 1
                    marker = marker * 10
                    x = x // 10
                    y = y // 10
                    limit = 1
        if j < i:
            if length > shared:
                shared = length
        forks = forks + marker
        other = other // 10
        j = j + 1
    parent = 0
    path = 0
    label = 0
    pos = 0
    word = suffix
    while word > 0:
        digit = word % 10
        word = word // 10
        pos = pos + 1
        head = path * 10
        path = head + digit
        tail = label * 10
        label = tail + digit
        forks = forks // 10
        count = forks % 10
        if count > 0:
            if pos > shared:
                leaf = 0
                if word == 0:
                    leaf = i
                print(parent)
                print(label)
                print(leaf)
            label = 0
            parent = path
    suffix = suffix // 10
    i = i + 1`,
};
