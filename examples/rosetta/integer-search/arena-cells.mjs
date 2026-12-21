// Reserve four two-digit integer slots. A mark records the next
// allocation index, so rewinding discards a whole group at once.
export const arenaCells = {
  pageid: 1946,
  revision: 399848,
  expected: [0, 14, 1, 26, 2, 31, 3, 42, 1, 57, 2, 63, 14, 57, 63],
  js: `let memory = 0;
let top = 0;
let mark = 0;
let requests = 42312614;
for (let event = 0; event < 6; event++) {
 if (event === 1) { mark = top; }
 if (event === 4) {
  top = mark;
  requests = 6357;
 }
 if (top < 4) {
  const pointer = top;
  top++;
  let place = 1;
  for (let i = 0; i < pointer; i++) { place *= 100; }
  const old = Math.trunc(memory / place) % 100;
  const item = requests % 100;
  requests = Math.trunc(requests / 100);
  memory += (item - old) * place;
  console.log(pointer);
  console.log(Math.trunc(memory / place) % 100);
 }
}
for (let j = 0; j < top; j++) {
 console.log(memory % 100);
 memory = Math.trunc(memory / 100);
}`,
  python: `stack = 0
saved = 0
size = 0
depth = 0
step = 0
requests = 14263142
while step < 6:
    if step == 1:
        saved = stack
        depth = size
    if step == 4:
        size = depth
        stack = saved
        requests = 57630000
    item = requests // 1000000
    rest = requests % 1000000
    requests = rest * 100
    stack = stack * 100
    stack = stack + item
    print(size)
    read = stack % 100
    print(read)
    size = size + 1
    step = step + 1
place = 1
while size > 1:
    place = place * 100
    size = size - 1
while place > 0:
    value = stack // place
    print(value)
    stack = stack % place
    place = place // 100`,
};
