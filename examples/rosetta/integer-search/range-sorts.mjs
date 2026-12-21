import { indent } from './primes.mjs';

// Recursive sorts with explicit call frames. Each nontrivial interval
// records its two zero-based bounds on separate stacks. Its last index
// is positive, which distinguishes a pending frame from the empty stack.
const readBounds = `let left = starts % 8;
let right = stops % 8;
starts = Math.trunc(starts / 8);
stops = Math.trunc(stops / 8);
let lower = 1;
let upper = 1;
let cursor = 0;
while (cursor < right) {
  if (cursor < left) {
    lower *= 8;
  }
  upper *= 8;
  cursor += 1;
}`;
const reverseBounds = `start = starts % 10
stop = stops % 10
starts = starts // 10
stops = stops // 10
high = head
low = head
position = 0
while position < stop:
    if position < start:
        high = high // 10
    low = low // 10
    position = position + 1`;

const swap = (mark) => `let small = Math.trunc(packed / lower) % 8;
let large = Math.trunc(packed / upper) % 8;
if (small > large) {
  packed += (small - large) * (upper - lower);
  ${mark ? 'changed = 1;' : ''}
}`;
const reverseSwap = (mark) => `first = packed // high
first = first % 10
second = packed // low
second = second % 10
if first > second:
    item = first - second
    position = high - low
    item = item * position
    packed = packed - item${mark ? '\n    changed = 1' : ''}`;

const circle = {
  pageid: 10480,
  revision: 414492,
  showInput: true,
  js: `let changed = 1;
while (changed === 1) {
  changed = 0;
  let starts = 0;
  let stops = size - 1;
  while (stops > 0) {
    ${readBounds}
    while (lower < upper) {
      ${swap(true)}
      lower *= 8;
      upper = Math.trunc(upper / 8);
    }
    if (lower === upper) {
      upper *= 8;
      ${swap(true)}
    }
    let middle = Math.trunc((left + right) / 2);
    if (middle + 1 < right) {
      starts = starts * 8 + middle + 1;
      stops = stops * 8 + right;
    }
    if (left < middle) {
      starts = starts * 8 + left;
      stops = stops * 8 + middle;
    }
  }
}`,
  // Visit the right subtree first. In an odd interval the central
  // element is paired with its right neighbor after the inward sweep.
  python: `changed = 1
while changed == 1:
    changed = 0
    starts = 0
    stops = width - 1
    while stops > 0:
${indent(reverseBounds, 2)}
        while high > low:
${indent(reverseSwap(true), 3)}
            high = high // 10
            low = low * 10
        if high == low:
            low = low // 10
${indent(reverseSwap(true), 3)}
        middle = stop - start
        middle = middle // 2
        middle = middle + start
        if start < middle:
            starts = starts * 10
            starts = starts + start
            stops = stops * 10
            stops = stops + middle
        middle = middle + 1
        if middle < stop:
            starts = starts * 10
            starts = starts + middle
            stops = stops * 10
            stops = stops + stop`,
};

const stooge = {
  pageid: 5347,
  revision: 414507,
  // Keep the continuation of the parent under the next child. The three
  // calls visit the first two thirds, last two thirds and first two thirds.
  js: `let starts = 0;
let stops = size - 1;
let phases = 0;
while (stops > 0) {
  ${readBounds}
  let phase = phases % 4;
  phases = Math.trunc(phases / 4);
  if (phase === 0) {
    ${swap(false)}
  }
  let third = Math.trunc((right - left + 1) / 3);
  if (third > 0) {
    if (phase < 2) {
      starts = starts * 8 + left;
      stops = stops * 8 + right;
      phases = phases * 4 + phase + 1;
    }
    if (phase === 1) {
      left += third;
    }
    if (phase !== 1) {
      right -= third;
    }
    starts = starts * 8 + left;
    stops = stops * 8 + right;
    phases *= 4;
  }
}`,
  // Push all three ranges at once. For seven inputs the longest pending
  // stack is nine decimal digits, each at most six.
  python: `starts = 0
stops = width - 1
while stops > 0:
${indent(reverseBounds)}
${indent(reverseSwap(false))}
    third = stop - start
    third = third + 1
    third = third // 3
    if third > 0:
        starts = starts * 10
        starts = starts + start
        stops = stops * 10
        stops = stops + stop
        stops = stops - third
        starts = starts * 10
        starts = starts + start
        starts = starts + third
        stops = stops * 10
        stops = stops + stop
        starts = starts * 10
        starts = starts + start
        stops = stops * 10
        stops = stops + stop
        stops = stops - third`,
};

const quick = {
  pageid: 560,
  revision: 420513,
  // Partition around the rightmost pivot. Everything before slot is
  // strictly smaller than the pivot.
  js: `let starts = 0;
let stops = size - 1;
while (stops > 0) {
  ${readBounds}
  let pivot = Math.trunc(packed / upper) % 8;
  let scan = lower;
  let slot = left;
  while (scan < upper) {
    let value = Math.trunc(packed / scan) % 8;
    if (value < pivot) {
      packed += (Math.trunc(packed / lower) % 8 - value) * (scan - lower);
      lower *= 8;
      slot += 1;
    }
    scan *= 8;
  }
  packed += (Math.trunc(packed / lower) % 8 - pivot) * (upper - lower);
  if (left + 1 < slot) {
    starts = starts * 8 + left;
    stops = stops * 8 + slot - 1;
  }
  if (slot + 1 < right) {
    starts = starts * 8 + slot + 1;
    stops = stops * 8 + right;
  }
}`,
  // Start with the leftmost pivot and collect larger values at the right.
  python: `starts = 0
stops = width - 1
while stops > 0:
${indent(reverseBounds)}
    pivot = packed // high
    pivot = pivot % 10
    scan = low
    slot = stop
    while scan < high:
        value = packed // scan
        value = value % 10
        if value > pivot:
            item = packed // low
            item = item % 10
            item = value - item
            position = scan - low
            item = item * position
            packed = packed - item
            low = low * 10
            slot = slot - 1
        scan = scan * 10
    item = packed // low
    item = item % 10
    item = pivot - item
    position = high - low
    item = item * position
    packed = packed - item
    position = slot + 1
    if position < stop:
        starts = starts * 10
        starts = starts + position
        stops = stops * 10
        stops = stops + stop
    position = slot - 1
    if start < position:
        starts = starts * 10
        starts = starts + start
        stops = stops * 10
        stops = stops + position`,
};

export const rangeSorts = [circle, stooge, quick];
