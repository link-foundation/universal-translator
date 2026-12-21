import { sampler } from './sampling.mjs';
import { pack } from './packed.mjs';

const list = [5, 9, 0, 9, 3, 7];
const random = sampler();
export const randomItem = {
  pageid: 7596,
  revision: 420073,
  expected: Array.from({ length: 10 }, () => random(list.length)).flatMap(
    (i) => [i, list[i]]
  ),
  js: `let state = 14;
let count = 0;
while (count < 10) {
  state = (state * 25173 + 13849) % 65536;
  if (state < 65532) {
    const index = Math.trunc(state / 10922);
    let place = 1;
    for (let i = 0; i < index; i++) {
      place *= 10;
    }
    console.log(index);
    console.log(Math.trunc(${pack(list, 10)} / place) % 10);
    count++;
  }
}`,
  python: `state = 14
left = 10
while left > 0:
    product = state * 25173
    product = product + 13849
    state = product % 65536
    if state < 65532:
        index = state // 10922
        data = ${pack([...list].reverse(), 10)}
        offset = 5 - index
        while offset > 0:
            data = data // 10
            offset = offset - 1
        value = data % 10
        print(index)
        print(value)
        left = left - 1`,
};

const cases = [
  [],
  [10],
  [10, 20],
  [10, 20, 30],
  Array.from({ length: 12 }, (_, i) => 11 + i),
];
function oracle(cycle) {
  const draw = sampler();
  return cases.flatMap((input) => {
    const items = [...input];
    for (let i = items.length - 1; i > 0; i--) {
      const j = draw(cycle ? i : i + 1);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return [items.length, ...items];
  });
}

function shuffle(cycle) {
  const width = cycle ? 'i' : 'i + 1';
  // Two blocks of six base-13 ordinal positions hold all twelve items.
  const js = `let state = 14;
for (let sample = 0; sample < 5; sample++) {
  let size = sample;
  if (sample === 4) {
    size = 12;
  }
  console.log(size);
  let low = ${pack([1, 2, 3, 4, 5, 6], 13)};
  let high = ${pack([7, 8, 9, 10, 11, 12], 13)};
  for (let i = size - 1; i > 0; i--) {
    const choices = ${width};
    const bucket = Math.trunc(65536 / choices);
    let value = 65536;
    while (value >= choices * bucket) {
      state = (state * 25173 + 13849) % 65536;
      value = state;
    }
    const j = Math.trunc(value / bucket);
    let first = low;
    let second = low;
    if (i >= 6) {
      first = high;
    }
    if (j >= 6) {
      second = high;
    }
    let a = 1;
    let b = 1;
    for (let left = 0; left < i % 6; left++) {
      a *= 13;
    }
    for (let right = 0; right < j % 6; right++) {
      b *= 13;
    }
    const change = Math.trunc(second / b) % 13 - Math.trunc(first / a) % 13;
    if (i < 6) {
      low += change * a;
    }
    if (i >= 6) {
      high += change * a;
    }
    if (j < 6) {
      low -= change * b;
    }
    if (j >= 6) {
      high -= change * b;
    }
  }
  for (let index = 0; index < size; index++) {
    if (index === 6) {
      low = high;
    }
    const item = low % 13;
    low = Math.trunc(low / 13);
    if (size === 12) {
      console.log(item + 10);
    }
    if (size < 12) {
      console.log(item * 10);
    }
  }
}`;
  // Encode swap partners in mixed radix. Following the swaps backwards
  // recovers the original item at any final position without mutating it.
  const python = `state = 14
sample = 0
while sample < 5:
    size = sample
    if sample == 4:
        size = 12
    print(size)
    swaps = 0
    i = size - 1
    while i > 0:
        choices = ${width}
        width = 65536 // choices
        bound = width * choices
        product = state * 25173
        product = product + 13849
        state = product % 65536
        if state < bound:
            partner = state // width
            swaps = swaps * choices
            swaps = swaps + partner
            i = i - 1
    index = 0
    while index < size:
        current = index
        trace = swaps
        i = 1
        while i < size:
            choices = ${width}
            partner = trace % choices
            trace = trace // choices
            before = current
            if before == i:
                current = partner
            if before == partner:
                current = i
            i = i + 1
        item = current + 1
        value = item * 10
        if size == 12:
            value = item + 10
        print(value)
        index = index + 1
    sample = sample + 1`;
  return { js, python, expected: oracle(cycle) };
}

export const knuth = { pageid: 2101, revision: 420072, ...shuffle(false) };
export const sattolo = { pageid: 11397, revision: 420477, ...shuffle(true) };
