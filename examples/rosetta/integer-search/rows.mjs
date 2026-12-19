import { sequence } from './primes.mjs';

// Each position in the elimination order is also an independent query.
// Work back from the requested removal, undoing the rotation at each step.
function order(size, step) {
  const ring = sequence(size, 0);
  let index = 0;
  return sequence(size).map(() => {
    index = (index + step - 1) % ring.length;
    return ring.splice(index, 1)[0];
  });
}
const circle = {
  pageid: 9045,
  revision: 419716,
  expected: [...order(5, 2), ...order(41, 3)],
  js: `function position(count, stride, turn) {
  let size = count - turn + 1;
  let index = (stride - 1) % size;
  while (size < count) {
    size++;
    index = (index + stride) % size;
  }
  return index;
}

for (let sample = 0; sample < 2; sample++) {
  let count = 5 + sample * 36;
  for (let turn = 1; turn <= count; turn++) {
    console.log(position(count, 2 + sample, turn));
  }
}`,
  // Walk the circle directly. Two bit sets keep all 41 positions in range.
  python: `sample = 0
while sample < 2:
    size = sample * 36
    size = size + 5
    stride = sample + 2
    low = 0
    high = 0
    place = 0
    weight = 1
    remaining = size
    skip = stride
    while remaining > 0:
        bits = low
        if place > 20:
            bits = high
        flag = bits // weight
        flag = flag % 2
        if flag == 0:
            skip = skip - 1
            if skip == 0:
                print(place)
                if place < 21:
                    low = low + weight
                if place > 20:
                    high = high + weight
                remaining = remaining - 1
                skip = stride
        weight = weight * 2
        place = place + 1
        if place == 21:
            weight = 1
        if place == size:
            place = 0
            weight = 1
    sample = sample + 1`,
};

const floyd = {
  pageid: 8788,
  revision: 417323,
  expected: [...sequence(15), ...sequence(105)],
  js: `for (let count = 5; count <= 14; count += 9) {
  let value = 0;
  for (let row = 1; row <= count; row++) {
    for (let column = 1; column <= row; column++) {
      value++;
      console.log(value);
    }
  }
}`,
  python: `height = 5
while height <= 14:
    row = 0
    while row < height:
        nextrow = row + 1
        start = row * nextrow
        start = start // 2
        column = 1
        while column <= nextrow:
            number = start + column
            print(number)
            column = column + 1
        row = nextrow
    height = height + 9`,
};

const squares = [
  ...sequence(66, 0),
  ...sequence(6, 0).map((i) => 7 ** (2 * i + 1)),
];
const roots = {
  pageid: 12963,
  revision: 420302,
  expected: squares.map((n) => Math.floor(Math.sqrt(n))),
  // Start at the highest fitting power of four. The next one might overflow.
  js: `function root(value) {
  let scale = 1;
  while (scale <= Math.trunc(value / 4)) {
    scale *= 4;
  }
  let rest = value;
  let result = 0;
  while (scale > 0) {
    let trial = result + scale;
    result = Math.trunc(result / 2);
    if (rest >= trial) {
      rest -= trial;
      result += scale;
    }
    scale = Math.trunc(scale / 4);
  }
  return result;
}

let power = 7;
for (let index = 0; index < 72; index++) {
  let argument = index;
  if (index >= 66) {
    argument = power;
    if (index < 71) {
      power *= 49;
    }
  }
  console.log(root(argument));
}`,
  python: `index = 0
n = 0
while index < 72:
    if index < 66:
        n = index
    if index == 66:
        n = 7
    if index > 66:
        n = n * 49
    answer = 0
    bit = 32768
    while bit > 0:
        candidate = answer + bit
        quotient = n // candidate
        if candidate <= quotient:
            answer = candidate
        bit = bit // 2
    print(answer)
    index = index + 1`,
};

export const rows = [circle, floyd, roots];
