// Rotate values into their final positions. Ranks count strictly smaller
// values in the suffix, then skip already placed copies of the same value.
const cycle = {
  pageid: 10211,
  revision: 414497,
  js: `let start = 1;
while (start < tail) {
  let carry = Math.trunc(packed / start) % 8;
  let active = 1;
  while (active === 1) {
    let slot = start;
    let scan = start * 8;
    while (scan <= tail) {
      if (Math.trunc(packed / scan) % 8 < carry) {
        slot *= 8;
      }
      scan *= 8;
    }
    if (slot === start) {
      active = 0;
    }
    if (slot > start) {
      while (Math.trunc(packed / slot) % 8 === carry) {
        slot *= 8;
      }
    }
    let previous = Math.trunc(packed / slot) % 8;
    if (previous !== carry) {
      packed += (carry - previous) * slot;
      carry = previous;
    }
  }
  start *= 8;
}`,
  // Place maxima at the right, reducing the live prefix after each cycle.
  python: `start = 1
while start < head:
    carry = packed // start
    carry = carry % 10
    active = 1
    while active == 1:
        slot = start
        scan = head
        while scan > start:
            item = packed // scan
            item = item % 10
            if item > carry:
                slot = slot * 10
            scan = scan // 10
        if slot == start:
            active = 0
        previous = packed // slot
        previous = previous % 10
        if slot > start:
            while previous == carry:
                slot = slot * 10
                previous = packed // slot
                previous = previous % 10
        if previous != carry:
            change = carry - previous
            change = change * slot
            packed = packed + change
            carry = previous
    start = start * 10`,
};

const permutation = {
  pageid: 1204,
  revision: 419512,
  // Heap's iterative permutation generator. Each octal counter belongs
  // to a prefix. A new permutation costs a single transposition.
  js: `let counters = 0;
let width = 1;
let limit = 0;
let sorted = 0;
while (sorted === 0) {
  sorted = 1;
  let scan = 1;
  while (scan < tail) {
    let adjacent = Math.trunc(packed / scan);
    if (adjacent % 8 > Math.trunc(adjacent / 8) % 8) {
      sorted = 0;
    }
    scan *= 8;
  }
  if (sorted === 0) {
    let count = Math.trunc(counters / width) % 8;
    while (count === limit) {
      counters -= count * width;
      width *= 8;
      limit += 1;
      count = Math.trunc(counters / width) % 8;
    }
    let first = 1;
    if (limit % 2 === 1) {
      while (count > 0) {
        first *= 8;
        count -= 1;
      }
    }
    let difference = Math.trunc(packed / first) % 8 - Math.trunc(packed / width) % 8;
    packed += difference * (width - first);
    counters += width;
    width = 1;
    limit = 0;
  }
}`,
  // Take the lexicographic predecessor. Exchange the last descent
  // with the rightmost smaller digit, then reverse the ascending suffix.
  python: `sorted = 0
while sorted == 0:
    sorted = 1
    scan = 1
    pivot = 0
    while scan < head:
        item = packed // scan
        right = item % 10
        item = item // 10
        left = item % 10
        if left > right:
            if sorted == 1:
                pivot = scan * 10
                sorted = 0
        scan = scan * 10
    if sorted == 0:
        item = packed // pivot
        item = item % 10
        low = 1
        right = packed % 10
        while item <= right:
            low = low * 10
            right = packed // low
            right = right % 10
        change = item - right
        gap = pivot - low
        change = change * gap
        packed = packed - change
        high = pivot // 10
        low = 1
        while low < high:
            left = packed // high
            left = left % 10
            right = packed // low
            right = right % 10
            change = left - right
            gap = high - low
            change = change * gap
            packed = packed - change
            low = low * 10
            high = high // 10`,
};

// Each pass extracts one nondecreasing subsequence. The merge consumes
// the smallest remaining element in JavaScript and the largest in Python.
const strand = {
  pageid: 6938,
  revision: 419483,
  js: `let pending = size;
let result = 0;
while (pending > 0) {
  let kept = 0;
  let skipped = 1;
  let run = 0;
  let next = 1;
  let previous = 0;
  let count = 0;
  let remaining = size - pending;
  while (pending > 0) {
    let digit = packed % 8;
    packed = Math.trunc(packed / 8);
    if (digit < previous) {
      kept += digit * skipped;
      skipped *= 8;
      count += 1;
    }
    if (digit >= previous) {
      run += digit * next;
      next *= 8;
      previous = digit;
    }
    pending -= 1;
  }
  let merged = 0;
  let landing = 1;
  while (landing * skipped <= tail) {
    let take = 0;
    if (next > 1) {
      if (remaining === 0) {
        take = 1;
      }
      if (run % 8 < result % 8) {
        take = 1;
      }
    }
    if (take === 1) {
      merged += run % 8 * landing;
      run = Math.trunc(run / 8);
      next = Math.trunc(next / 8);
    }
    if (take === 0) {
      merged += result % 8 * landing;
      result = Math.trunc(result / 8);
      remaining -= 1;
    }
    landing *= 8;
  }
  result = merged;
  packed = kept;
  pending = count;
}
packed = result;`,
  python: `pending = head
result = 0
length = 1
while pending > 0:
    run = 0
    bound = 1
    kept = 0
    count = 1
    previous = 0
    while pending > 0:
        item = packed // pending
        item = item % 10
        if item < previous:
            kept = kept * 10
            kept = kept + item
            count = count * 10
        if previous <= item:
            run = run * 10
            run = run + item
            bound = bound * 10
            previous = item
        pending = pending // 10
    packed = kept
    pending = count // 10
    merged = 0
    position = 1
    count = bound * length
    while position < count:
        first = result % 10
        second = run % 10
        choose = 0
        if bound > 1:
            if first <= second:
                choose = 1
        if choose == 1:
            item = second * position
            run = run // 10
            bound = bound // 10
        if choose == 0:
            item = first * position
            result = result // 10
        merged = merged + item
        position = position * 10
    length = count
    result = merged
packed = result`,
};

export const distributionSorts = [cycle, permutation, strand];
