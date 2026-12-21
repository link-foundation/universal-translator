// An arena of three tagged nodes in a cycle. Pointers are absolute
// addresses, so copying the data alone would retain references to the source.
function snapshot() {
  const records = [
    [1, 4],
    [2, 7],
    [3, 1],
  ];
  const describe = (offset, data) =>
    [0, 2, 1, 0].flatMap((i) => [i + offset, ...data[i]]);
  const copy = records.map((record) => record.slice());
  copy[0][1] = 9;
  records[2][1] = 0;
  return [...describe(1, records), ...describe(4, copy)];
}
export const copyCycle = {
  pageid: 7445,
  revision: 417231,
  expected: snapshot(),
  js: `let links = 213;
let tags = 321;
let values = 174;
let node = 1;
let seen = 0;
while (seen < 3) {
  let slot = 1;
  for (let i = 1; i < node; i++) { slot *= 10; }
  let next = Math.trunc(links / slot) % 10;
  let tag = Math.trunc(tags / slot) % 10;
  let data = Math.trunc(values / slot) % 10;
  let target = slot * 1000;
  links += (next + 3) * target;
  tags += tag * target;
  values += data * target;
  node = next;
  seen++;
}
values += (9 - Math.trunc(values / 1000) % 10) * 1000;
values -= Math.trunc(values / 100) % 10 * 100;
for (let root = 1; root <= 4; root += 3) {
  node = root;
  for (let visit = 0; visit < 4; visit++) {
    let place = 1;
    for (let j = 1; j < node; j++) { place *= 10; }
    console.log(node);
    console.log(Math.trunc(tags / place) % 10);
    console.log(Math.trunc(values / place) % 10);
    node = Math.trunc(links / place) % 10;
  }
}`,
  python: `tags = 321
values = 174
links = 213
labels = tags * 1000
tags = tags + labels
shift = values * 1000
values = values + shift
relocate = links + 333
pointers = relocate * 1000
links = links + pointers
prefix = values // 10000
high = prefix * 10000
low = values % 100
modified = high + 9000
values = modified + low
root = 1
while root <= 4:
    node = root
    step = 0
    while step < 4:
        print(node)
        types = tags
        items = values
        index = links
        while node > 1:
            types = types // 10
            items = items // 10
            index = index // 10
            node = node - 1
        tag = types % 10
        value = items % 10
        print(tag)
        print(value)
        node = index % 10
        step = step + 1
    root = root + 3`,
};
