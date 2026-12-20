import { chunks, lookup, select, pack } from './packed.mjs';
import { indent } from './primes.mjs';

// 0 tests emptiness, 1 dequeues, and d+2 enqueues d.
function fifo(pageid, revision, commands) {
  const entries = [];
  const expected = [];
  for (const command of commands) {
    if (command === 0) {
      expected.push(Number(entries.length === 0));
    } else if (command === 1) {
      expected.push(entries.shift() ?? -1);
    } else {
      entries.push(command - 2);
    }
  }
  // The front occupies the units digit. The rear moves as the length changes.
  const js = `let queue = 0;
let rear = 1;
for (let index = 0; index < ${commands.length}; index++) {
  const block = Math.trunc(index / 8);
  let packed = 0;
${indent(select('block', chunks(commands, 8, 12)))}
  for (let skip = 0; skip < index % 8; skip++) {
    packed = Math.trunc(packed / 12);
  }
  const action = packed % 12;
  if (action > 1) {
    queue += (action - 2) * rear;
    rear *= 10;
  }
  if (action === 1) {
    let value = 0 - 1;
    if (rear > 1) {
      value = queue % 10;
      queue = Math.trunc(queue / 10);
      rear = Math.trunc(rear / 10);
    }
    console.log(value);
  }
  if (action === 0) {
    let empty = 0;
    if (rear === 1) {
      empty = 1;
    }
    console.log(empty);
  }
}`;
  // Independent orientation. Pop the most significant digit, including zero.
  const python = `size = 0
queue = 0
index = 0
while index < ${commands.length}:
    offset = index % 7
    if offset == 0:
        group = index // 7
${indent(lookup('group', chunks(commands, 7, 12)), 2)}
    action = packed % 12
    packed = packed // 12
    if action == 0:
        empty = 0
        if size == 0:
            empty = 1
        print(empty)
    if action == 1:
        value = 0 - 1
        if size > 0:
            size = size - 1
            place = 1
            count = 0
            while count < size:
                place = place * 10
                count = count + 1
            value = queue // place
            queue = queue % place
        print(value)
    if action > 1:
        digit = action - 2
        queue = queue * 10
        queue = queue + digit
        size = size + 1
    index = index + 1`;
  return { pageid, revision, expected, js, python };
}

export const queueDefinition = fifo(
  594,
  420322,
  [0, 1, 2, 9, 0, 1, 9, 6, 1, 1, 1, 0, 1, 11, 0, 1, 0]
);
export const queueUsage = fifo(
  1619,
  420325,
  [0, 5, 3, 6, 3, 7, 11, 4, 8, 0, 1, 1, 7, 2, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0]
);

const priorities = [3, 4, 5, 1, 2];
export const priorityQueue = {
  pageid: 7564,
  revision: 417558,
  expected: priorities
    .map((priority, index) => [priority, index + 1])
    .sort(([a], [b]) => b - a)
    .flat(),
  // One digit per distinct priority, indexed by level.
  js: `let input = ${pack(priorities, 10)};
let slots = 0;
for (let task = 1; task <= 5; task++) {
  const priority = input % 10;
  input = Math.trunc(input / 10);
  let place = 1;
  for (let level = 1; level < priority; level++) {
    place *= 10;
  }
  slots += task * place;
}
while (slots > 0) {
  let factor = 1;
  let rank = 1;
  while (slots >= factor * 10) {
    factor *= 10;
    rank++;
  }
  console.log(rank);
  console.log(Math.trunc(slots / factor));
  slots %= factor;
}`,
  // Store priority by task ID, scanning for the maximum remaining value.
  python: `input = ${pack(priorities, 10)}
items = 0
weight = 1
while input > 0:
    priority = input % 10
    input = input // 10
    entry = priority * weight
    weight = weight * 10
    items = items + entry
while items > 0:
    scan = items
    task = 1
    best = 0
    winner = 0
    place = 1
    remove = 0
    while scan > 0:
        level = scan % 10
        if level > best:
            best = level
            winner = task
            remove = level * place
        scan = scan // 10
        place = place * 10
        task = task + 1
    print(best)
    print(winner)
    items = items - remove`,
};
