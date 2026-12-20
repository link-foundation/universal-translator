import { pack } from './packed.mjs';

// Insert after the given address. Zero means prepend. The third request
// names a nonexistent predecessor. All new addresses are freshly allocated.
const requests = [0, 1, 3, 0, 1, 2];
const order = [];
const expected = [];
for (const left of requests) {
  const valid = !left || order.includes(left);
  expected.push(Number(valid));
  if (valid) {
    order.splice(order.indexOf(left) + 1, 0, order.length + 1);
  }
}
expected.push(...order, ...order.reverse());

export const doubleList = {
  pageid: 1605,
  revision: 418484,
  expected,
  js: `let requests = ${pack(requests, 10)};
let head = 0;
let tail = 0;
let next = 0;
let previous = 0;
let field = 1;
let size = 0;
for (let index = 0; index < ${requests.length}; index++) {
  const left = requests % 10;
  requests = Math.trunc(requests / 10);
  let accepted = 0;
  if (left <= size) {
    size++;
    let right = head;
    if (left === 0) {
      head = size;
    }
    if (left > 0) {
      let place = 1;
      for (let i = 1; i < left; i++) {
        place *= 10;
      }
      right = Math.trunc(next / place) % 10;
      next += (size - right) * place;
    }
    if (right === 0) {
      tail = size;
    }
    if (right > 0) {
      let offset = 1;
      for (let j = 1; j < right; j++) {
        offset *= 10;
      }
      previous += (size - left) * offset;
    }
    next += right * field;
    previous += left * field;
    field *= 10;
    accepted = 1;
  }
  console.log(accepted);
}
let cursor = head;
for (let pass = 0; pass < 2; pass++) {
  while (cursor > 0) {
    console.log(cursor);
    let factor = 1;
    for (let k = 1; k < cursor; k++) {
      factor *= 10;
    }
    cursor = Math.trunc(next / factor) % 10;
  }
  cursor = tail;
  next = previous;
}`,
  // Store the head as the next address of a sentinel at address zero.
  // Refresh the reverse map by walking the chain after each insertion.
  python: `requests = ${pack(requests, 10)}
quantity = 0
links = 0
back = 0
tail = 0
end = 1
attempt = 0
while attempt < ${requests.length}:
    after = requests % 10
    requests = requests // 10
    success = 0
    if after <= quantity:
        quantity = quantity + 1
        end = end * 10
        factor = 1
        while after > 0:
            factor = factor * 10
            after = after - 1
        record = links // factor
        successor = record % 10
        delta = quantity - successor
        patch = delta * factor
        links = links + patch
        pointer = successor * end
        links = links + pointer
        back = 0
        tail = 0
        current = links % 10
        while current > 0:
            offset = 1
            index = 0
            while index < current:
                offset = offset * 10
                index = index + 1
            entry = offset * tail
            back = back + entry
            tail = current
            column = links // offset
            current = column % 10
        success = 1
    print(success)
    attempt = attempt + 1
current = links % 10
direction = 0
while direction < 2:
    while current > 0:
        print(current)
        lookup = links
        while current > 0:
            lookup = lookup // 10
            current = current - 1
        current = lookup % 10
    current = tail
    links = back
    direction = direction + 1`,
};
