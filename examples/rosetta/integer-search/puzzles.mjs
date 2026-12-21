// X + Y = 18 at the left of the third row. The apex is 60 + 7Y.
const pyramid = {
  pageid: 1122,
  revision: 417523,
  expected: [5, 13, 8],
  js: `for (let x = 0; x <= 18; x++) {
  for (let z = 0; z <= 18; z++) {
    let y = x + z;
    let left = x + 22 + y;
    let middle = 11 + 2 * y + 4;
    let right = y + 8 + z;
    if (left === 40) {
      if (left + 2 * middle + right === 151) {
        console.log(x);
        console.log(y);
        console.log(z);
      }
    }
  }
}`,
  python: `center = 0
while center <= 18:
    first = 18 - center
    last = center - first
    a = first + 11
    b = 11 + center
    c = center + 4
    d = 4 + last
    e = a + b
    f = b + c
    g = c + d
    h = e + f
    j = f + g
    top = h + j
    if top == 151:
        print(first)
        print(center)
        print(last)
    center = center + 1`,
};

const babbage = {
  pageid: 11125,
  revision: 420176,
  expected: [25264],
  js: `let root = 2;
while (root * root % 1000000 !== 269696) {
  root += 2;
}
console.log(root);`,
  python: `base = 0
answer = 0
while answer == 0:
    root = base + 14
    step = 22
    end = base + 100
    while root < end:
        square = root * root
        tail = square % 1000000
        if tail == 269696:
            answer = root
            end = root
        root = root + step
        step = 50 - step
    base = base + 100
print(answer)`,
};

const nuggets = {
  pageid: 12120,
  revision: 420040,
  expected: [43],
  js: `let largest = 0;
for (let n = 0; n <= 100; n++) {
  let matches = 0;
  for (let rest = n; rest >= 0; rest -= 20) {
    for (let left = rest; left >= 0; left -= 9) {
      if (left % 6 === 0) {
        matches++;
      }
    }
  }
  if (matches === 0) {
    largest = n;
  }
}
console.log(largest);`,
  python: `total = 100
answer = 0
while answer == 0:
    sixes = 0
    found = 0
    while sixes <= total:
        boxes = sixes
        while boxes <= total:
            missing = total - boxes
            residue = missing % 20
            if residue == 0:
                found = 1
            boxes = boxes + 9
        sixes = sixes + 6
    if found == 0:
        answer = total
    total = total - 1
print(answer)`,
};

const coconuts = {
  pageid: 10602,
  revision: 420965,
  expected: [3121, 233275],
  js: `for (let crew = 5; crew <= 6; crew++) {
  let stride = crew * crew;
  let start = stride - crew + 1;
  let found = 0;
  while (found === 0) {
    let pile = start;
    let count = 0;
    while (count < crew) {
      if (pile % crew !== 1) {
        count = crew + 1;
      }
      if (count < crew) {
        pile -= Math.trunc(pile / crew) + 1;
        count++;
      }
    }
    if (count === crew) {
      if (pile % crew === 0) {
        found = start;
      }
    }
    start += stride;
  }
  console.log(found);
}`,
  python: `sailors = 5
while sailors <= 6:
    group = sailors - 1
    stride = sailors * group
    morning = stride
    answer = 0
    while answer == 0:
        left = morning
        turns = sailors
        while turns > 0:
            rest = left % group
            if rest != 0:
                turns = 0
            if turns > 0:
                share = left // group
                left = left + share
                left = left + 1
                turns = turns - 1
                if turns == 0:
                    answer = left
        morning = morning + stride
    print(answer)
    sailors = sailors + 1`,
};

const palindrome = {
  pageid: 13964,
  revision: 420714,
  expected: [906609],
  js: `let best = 0;
let a = 999;
while (a * a > best) {
  let b = a;
  while (a * b > best) {
    let product = a * b;
    let part = product;
    let reversed = 0;
    while (part > 0) {
      reversed = reversed * 10 + part % 10;
      part = Math.trunc(part / 10);
    }
    if (product === reversed) {
      best = product;
    }
    b--;
  }
  a--;
}
console.log(best);`,
  python: `head = 998
answer = 0
while answer == 0:
    value = head
    part = head
    while part > 0:
        digit = part % 10
        value = value * 10
        value = value + digit
        part = part // 10
    factor = 990
    limit = factor * 999
    while value <= limit:
        remainder = value % factor
        if remainder == 0:
            answer = value
        factor = factor - 11
        limit = factor * 999
    head = head - 1
print(answer)`,
};

export const puzzles = [pyramid, babbage, nuggets, coconuts, palindrome];
