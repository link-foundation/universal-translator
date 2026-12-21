// Color records (value, next slot), one-based with zero as null.
const records = [
  [3, 7],
  [6, 6],
  [1, 5],
  [5, 2],
  [2, 1],
  [7, 0],
  [4, 4],
];
const pack = (field) => records.reduceRight((n, row) => n * 10 + row[field], 0);
const visits = [1, 2, 3, 4, 5, 6, 7, 1, 4, 5, 7, 4, 3];
export const iterators = {
  pageid: 14129,
  revision: 415004,
  expected: [...visits, ...visits.map((n) => 10 + n)],
  js: `function readSlot(word, index) {
  while (index > 1) {
    word = Math.trunc(word / 10);
    index--;
  }
  return word % 10;
}
let days = 7654321;
let colors = ${pack(0)};
let links = ${pack(1)};
for (let kind = 0; kind < 2; kind++) {
  for (let pass = 0; pass < 3; pass++) {
    let count = 7;
    if (pass > 0) { count = 3; }
    for (let i = 1; i <= count; i++) {
      let target = i;
      if (pass > 0) {
        if (i > 1) { target = i + 2; }
      }
      if (pass === 2) { target = 8 - target; }
      let slot = target;
      let first = target;
      if (kind === 1) {
        slot = 3;
        first = 1;
      }
      for (let n = first; n <= target; n++) {
        let word = links;
        if (n === target) {
          word = days;
          if (kind === 1) { word = colors; }
        }
        let value = readSlot(word, slot);
        slot = value;
      }
      console.log(slot + 10 * kind);
    }
  }
}`,
  python: `days = 7654321
values = ${pack(0)}
links = ${pack(1)}
kind = 0
while kind < 2:
    forward = 0
    backward = 0
    place = 1
    pos = 3
    stream = days
    while stream > 0:
        item = stream % 10
        if kind == 1:
            slot = pos
            payload = values
            edges = links
            while slot > 1:
                payload = payload // 10
                edges = edges // 10
                slot = slot - 1
            item = payload % 10
            pos = edges % 10
        mapped = item * place
        forward = forward + mapped
        shift = backward * 10
        backward = shift + item
        stream = stream // 10
        place = place * 10
    offset = kind * 10
    passnum = 0
    while passnum < 3:
        items = forward
        if passnum == 2:
            items = backward
        index = 1
        while items > 0:
            show = 0
            if passnum == 0:
                show = 1
            if index == 1:
                show = 1
            if index == 4:
                show = 1
            if index == 5:
                show = 1
            if show == 1:
                digit = items % 10
                label = offset + digit
                print(label)
            index = index + 1
            items = items // 10
        passnum = passnum + 1
    kind = kind + 1`,
};
