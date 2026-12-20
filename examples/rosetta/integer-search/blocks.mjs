// Persistent front blocks of capacities 1, 2 and 4. A list header
// comprises block capacity, number used and a reference to the block.
export const blocks = {
  pageid: 6628,
  revision: 420911,
  expected: [6, 9, 5, 1, 4, 1, 3, 5, 5, 1, 4, 1, 3, 3, 4, 1, 3, 6, 9],
  js: `let input = 951413;
let cap = 1;
let used = 0;
let top = 0;
let older = 0;
let oldest = 0;
while (input > 0) {
  if (used === cap) {
    oldest = older;
    older = top;
    top = 0;
    used = 0;
    cap *= 2;
  }
  top = top * 10 + input % 10;
  used++;
  input = Math.trunc(input / 10);
}
let current = top;
let size = used;
let capacity = cap;
for (let run = 0; run < 4; run++) {
  if (run === 1) {
    current = Math.trunc(current / 10);
    size--;
  }
  if (run === 2) {
    while (size > 0) {
      current = Math.trunc(current / 10);
      size--;
    }
    capacity = Math.trunc(capacity / 2);
    size = capacity;
    current = older;
  }
  if (run === 3) {
    current = top;
    capacity = cap;
    size = used;
  }
  let length = size + capacity - 1;
  console.log(length);
  if (run === 3) { length = 1; }
  for (let index = 0; index < length; index++) {
    let block = current;
    let offset = index;
    let width = capacity;
    let count = size;
    while (offset >= count) {
      offset -= count;
      width = Math.trunc(width / 2);
      count = width;
      if (width === 2) { block = older; }
      if (width === 1) { block = oldest; }
    }
    while (offset > 0) {
      block = Math.trunc(block / 10);
      offset--;
    }
    console.log(block % 10);
  }
}`,
  python: `items = 314159
unit = 100000
first = 0
second = 0
third = 0
count = 0
while unit > 0:
    digit = items // unit
    items = items % unit
    unit = unit // 10
    count = count + 1
    if count == 1:
        first = digit
    if count == 2:
        second = digit
    if count == 3:
        temp = digit * 10
        second = second + temp
    if count > 3:
        shift = count - 4
        while shift > 0:
            digit = digit * 10
            shift = shift - 1
        third = third + digit
run = 0
while run < 4:
    length = count
    if run == 1:
        length = length - 1
    if run == 2:
        length = 3
    print(length)
    index = length
    limit = 0
    if run == 3:
        limit = length - 1
    while index > limit:
        value = first
        shift = 0
        if index > 1:
            value = second
            shift = index - 2
        if index > 3:
            value = third
            shift = index - 4
        while shift > 0:
            value = value // 10
            shift = shift - 1
        element = value % 10
        print(element)
        index = index - 1
    run = run + 1`,
};
