// An array occupies one bounded integer. Each power of the radix is an
// address. JavaScript indexes octal digits from the low end and Python
// indexes decimal digits from the high end. Both retain repeated values.
import { patience } from './patience.mjs';
import { distributionSorts } from './distribution-sorts.mjs';
import { rangeSorts } from './range-sorts.mjs';
import { pack } from './packed.mjs';
import { indent } from './primes.mjs';

const left = 'let small = Math.trunc(packed / lower) % 8;';
const right = 'let large = Math.trunc(packed / upper) % 8;';
const exchange = 'packed += (small - large) * (upper - lower);';
const pair = `${left}
${right}`;
const reversePair = `first = packed // high
first = first % 10
second = packed // low
second = second % 10`;
const reverseSwap = `change = first - second
move = change * high
packed = packed - move
move = change * low
packed = packed + move`;

function compare(mark) {
  return `${pair}
if (small > large) {
  ${exchange}
  ${mark}
}`;
}

function adjacent(mark) {
  return `${reversePair}
if first > second:
${indent(reverseSwap)}
    ${mark}`;
}

const bubble = {
  pageid: 121,
  revision: 420280,
  // Move maxima to the right, omitting a growing sorted suffix.
  js: `let bound = tail;
let changed = 1;
while (changed === 1) {
  changed = 0;
  let lower = 1;
  while (lower < bound) {
    let upper = lower * 8;
    ${compare('changed = 1;')}
    lower = upper;
  }
  bound = Math.trunc(bound / 8);
}`,
  // Bubble minima left, recording where the last swap took place.
  python: `bound = head
while bound > 1:
    last = 1
    low = 1
    while low < bound:
        high = low * 10
${indent(adjacent('last = low'), 2)}
        low = high
    bound = last`,
};

function cocktail(shifting) {
  return {
    pageid: shifting ? 12876 : 1481,
    revision: shifting ? 414494 : 417781,
    js: `let start = 1;
let finish = tail;
let changed = 1;
while (changed === 1) {
  changed = 0;
  let lower = start;
  while (lower < finish) {
    let upper = lower * 8;
    ${compare(shifting ? 'changed = lower;' : 'changed = 1;')}
    lower = upper;
  }
  if (changed > 0) {
    ${shifting ? 'finish = changed;' : ''}
    changed = 0;
    let back = finish;
    while (back > start) {
      lower = Math.trunc(back / 8);
      let upper = back;
      ${compare(shifting ? 'changed = back;' : 'changed = 1;')}
      back = lower;
    }
    ${shifting ? 'start = changed;' : ''}
    if (changed > 0) {
      changed = 1;
    }
  }
}`,
    // Start with a backward pass. A zero last-swap address ends either pass.
    python: `start = head
finish = 1
last = 1
while last > 0:
    low = finish
    last = 0
    while low < start:
        high = low * 10
${indent(adjacent(shifting ? 'last = low' : 'last = 1'), 2)}
        low = high
    if last > 0:
${shifting ? '        start = last\n' : ''}        high = start
        last = 0
        while high > finish:
            low = high // 10
${indent(adjacent(shifting ? 'last = high' : 'last = 1'), 3)}
            high = low${shifting ? '\n        finish = last' : ''}`,
  };
}

const gnome = {
  pageid: 1995,
  revision: 419182,
  js: `let lower = 1;
while (lower < tail) {
  let upper = lower * 8;
  ${pair}
  if (small <= large) {
    lower = upper;
  }
  if (small > large) {
    ${exchange}
    if (lower > 1) {
      lower = Math.trunc(lower / 8);
    }
  }
}`,
  // Jump directly to the unexplored suffix after repairing an inversion.
  python: `high = head
resume = head // 10
while high > 1:
    low = high // 10
${indent(reversePair)}
    if first > second:
${indent(reverseSwap, 2)}
        high = high * 10
    if first <= second:
        high = resume
        resume = resume // 10
    if high > head:
        high = resume
        resume = resume // 10`,
};

const selection = {
  pageid: 1473,
  revision: 414505,
  js: `let lower = 1;
while (lower < tail) {
  ${left}
  let upper = lower;
  let large = small;
  let scan = lower;
  while (scan < tail) {
    scan *= 8;
    let item = Math.trunc(packed / scan) % 8;
    if (item < large) {
      large = item;
      upper = scan;
    }
  }
  ${exchange}
  lower *= 8;
}`,
  // Select the maximum from the remaining prefix and place it last.
  python: `low = 1
while low < head:
    second = packed // low
    second = second % 10
    first = second
    high = low
    scan = head
    while scan > low:
        item = packed // scan
        item = item % 10
        if item > first:
            high = scan
            first = item
        scan = scan // 10
${indent(reverseSwap)}
    low = low * 10`,
};

function insertion(shell) {
  // Gaps are measured in slots. The ordinary insertion sort only uses one.
  return {
    pageid: shell ? 1212 : 625,
    revision: shell ? 414506 : 420960,
    js: `let gap = ${shell ? 'Math.trunc(size / 2)' : '1'};
while (gap > 0) {
  let stride = 1;
  for (let power = 0; power < gap; power++) {
    stride *= 8;
  }
  let scan = stride;
  while (scan <= tail) {
    let upper = scan;
    let active = 1;
    while (active === 1) {
      let lower = Math.trunc(upper / stride);
      active = 0;
      if (lower > 0) {
        ${pair}
        if (small > large) {
          ${exchange}
          upper = lower;
          active = 1;
        }
      }
    }
    scan *= 8;
  }
  gap = Math.trunc(gap / 2);
}`,
    // Move larger items up, then write the saved value into its final slot.
    python: `gap = ${shell ? 'width // 2' : '1'}
while gap > 0:
    stride = 1
    power = gap
    while power > 0:
        stride = stride * 10
        power = power - 1
    scan = head // stride
    while scan > 0:
        key = packed // scan
        key = key % 10
        low = scan
        high = low * stride
        while high <= head:
            first = packed // high
            first = first % 10
            if first <= key:
                high = head * 10
            if first > key:
                part = packed // low
                part = part % 10
                change = first - part
                change = change * low
                packed = packed + change
                low = high
                high = low * stride
        part = packed // low
        part = part % 10
        change = key - part
        change = change * low
        packed = packed + change
        scan = scan // 10
    gap = gap // 2`,
  };
}

const comb = {
  pageid: 3159,
  revision: 417783,
  js: `let gap = size;
let changed = 1;
while (changed === 1) {
  gap = Math.trunc(gap * 10 / 13);
  changed = 0;
  if (gap < 1) {
    gap = 1;
  }
  if (gap > 1) {
    changed = 1;
  }
  let upper = 1;
  for (let power = 0; power < gap; power++) {
    upper *= 8;
  }
  let lower = 1;
  while (upper <= tail) {
    ${compare('changed = 1;')}
    lower *= 8;
    upper *= 8;
  }
}`,
  // Sweep towards the smallest address and shrink by 5/4.
  python: `gap = width
again = 1
while again > 0:
    gap = gap * 4
    gap = gap // 5
    if gap == 0:
        gap = 1
    again = gap - 1
    high = 1
    power = gap
    while power > 0:
        high = high * 10
        power = power - 1
    low = 1
    while high <= head:
${indent(adjacent('again = 1'), 2)}
        high = high * 10
        low = low * 10`,
};

const counting = {
  pageid: 2090,
  revision: 417784,
  // One three-bit counter per possible input digit. Seven slots fit.
  js: `let counts = 0;
let read = 1;
while (read <= tail) {
  let item = Math.trunc(packed / read) % 8;
  let unit = 1;
  while (item > 0) {
    item -= 1;
    unit *= 8;
  }
  counts += unit;
  read *= 8;
}
packed = 0;
let write = 1;
let value = 0;
while (counts > 0) {
  let count = counts % 8;
  while (count > 0) {
    packed += value * write;
    write *= 8;
    count -= 1;
  }
  value += 1;
  counts = Math.trunc(counts / 8);
}`,
  // Count down from seven and append each bucket from the low end.
  python: `counts = 0
scan = head
while scan > 0:
    value = packed // scan
    value = value % 10
    distance = 7 - value
    step = 1
    while distance > 0:
        step = step * 8
        distance = distance - 1
    counts = counts + step
    scan = scan // 10
value = 7
packed = 0
place = 1
while counts > 0:
    count = counts % 8
    while count > 0:
        part = value * place
        packed = packed + part
        place = place * 10
        count = count - 1
    counts = counts // 8
    value = value - 1`,
};

const radix = {
  pageid: 6623,
  revision: 420518,
  // Stable least-significant-bit passes, writing from the first slot.
  js: `let bit = 1;
while (bit < 8) {
  let result = 0;
  let write = 1;
  for (let bucket = 0; bucket < 2; bucket++) {
    let scan = 1;
    while (scan <= tail) {
      let value = Math.trunc(packed / scan) % 8;
      if (Math.trunc(value / bit) % 2 === bucket) {
        result += write * value;
        write *= 8;
      }
      scan *= 8;
    }
  }
  packed = result;
  bit *= 2;
}`,
  // Partition into three queues at each ternary digit.
  python: `place = 1
while place < 8:
    ordered = 0
    bucket = 0
    while bucket < 3:
        scan = head
        while scan > 0:
            value = packed // scan
            value = value % 10
            digit = value // place
            digit = digit % 3
            if digit == bucket:
                ordered = ordered * 10
                ordered = ordered + value
            scan = scan // 10
        bucket = bucket + 1
    packed = ordered
    place = place * 3`,
};

const pancake = {
  pageid: 4434,
  revision: 414502,
  showInput: true,
  // Bring the largest value to the front, then flip it to the back.
  js: `let bound = tail;
while (bound > 1) {
  let maximum = packed % 8;
  let pivot = 1;
  let scan = 8;
  while (scan <= bound) {
    let value = Math.trunc(packed / scan) % 8;
    if (value > maximum) {
      maximum = value;
      pivot = scan;
    }
    scan *= 8;
  }
  for (let turn = 0; turn < 2; turn++) {
    let lower = 1;
    let upper = pivot;
    while (lower < upper) {
      ${pair}
      ${exchange}
      lower *= 8;
      upper = Math.trunc(upper / 8);
    }
    pivot = bound;
  }
  bound = Math.trunc(bound / 8);
}`,
  // Only flip suffixes. Reverse each by accumulating digits in reverse.
  python: `bound = head
while bound > 1:
    minimum = 8
    pivot = 1
    scan = 1
    while scan <= bound:
        value = packed // scan
        value = value % 10
        if value < minimum:
            minimum = value
            pivot = scan
        scan = scan * 10
    turn = 0
    while turn < 2:
        rest = packed
        flipped = 0
        place = 1
        while place <= pivot:
            value = rest % 10
            rest = rest // 10
            flipped = flipped * 10
            flipped = flipped + value
            place = place * 10
        packed = rest * place
        packed = packed + flipped
        pivot = bound
        turn = turn + 1
    bound = bound // 10`,
};

const bead = {
  pageid: 5616,
  revision: 420626,
  // Drop the beads in each column onto successively higher rows.
  js: `let settled = 0;
for (let column = 0; column < 7; column++) {
  let landing = tail;
  let scan = 1;
  while (scan <= tail) {
    if (Math.trunc(packed / scan) % 8 > column) {
      settled += landing;
      landing = Math.trunc(landing / 8);
    }
    scan *= 8;
  }
}
packed = settled;`,
  // Remove one bead from every nonempty row, accumulating the whole column.
  python: `settled = 0
while packed > 0:
    column = 0
    scan = head
    while scan > 0:
        value = packed // scan
        value = value % 10
        if value > 0:
            packed = packed - scan
            column = column * 10
            column = column + 1
        scan = scan // 10
    settled = settled + column
packed = settled`,
};

const algorithms = [
  {
    pageid: 321,
    revision: 418114,
    js: selection.js,
    python: insertion(false).python,
  },
  ...rangeSorts,
  ...distributionSorts,
  bubble,
  insertion(false),
  insertion(true),
  selection,
  cocktail(false),
  gnome,
  counting,
  comb,
  pancake,
  patience,
  bead,
  radix,
  cocktail(true),
];

// Fragments can occur at several block depths in the reference program.
function formatBlocks(source) {
  let depth = 0;
  return source
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line === '}') {
        depth--;
      }
      const result = '  '.repeat(depth) + line;
      if (line.endsWith('{')) {
        depth++;
      }
      return result;
    })
    .join('\n');
}

export function sortingExamples(values) {
  const size = values.length;
  if (
    size < 1 ||
    size > 7 ||
    values.some((n) => !Number.isInteger(n) || n < 0 || n > 7)
  ) {
    throw new RangeError('Expected one to seven octal digits');
  }
  const sorted = [...values].sort((a, b) => a - b);
  const show = (name) => `let ${name} = 1;
while (${name} <= tail) {
  console.log(Math.trunc(packed / ${name}) % 8);
  ${name} *= 8;
}`;
  const display = `position = head
while position > 0:
    item = packed // position
    item = item % 10
    print(item)
    position = position // 10`;
  return algorithms.map(({ pageid, revision, js, python, showInput }) => ({
    pageid,
    revision,
    expected: showInput ? [...values, ...sorted] : sorted,
    js: [
      `let packed = ${pack(values, 8)};`,
      `let tail = ${8 ** (size - 1)};`,
      ...(showInput ? [show('before')] : []),
      formatBlocks(js.replaceAll('size', String(size))),
      show('after'),
    ].join('\n'),
    python: [
      `packed = ${pack([...values].reverse(), 10)}`,
      `head = ${10 ** (size - 1)}`,
      ...(showInput ? [display] : []),
      python.replaceAll('width', String(size)),
      display,
    ].join('\n'),
  }));
}

// Keep the factorial search small enough for the native interpreter matrix.
export const sorts = [
  ...sortingExamples([6, 1, 7, 1, 2, 4, 3]).filter(
    ({ pageid }) => pageid !== 1204
  ),
  ...sortingExamples([3, 1, 2, 1]).filter(({ pageid }) => pageid === 1204),
];
