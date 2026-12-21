import { sampler } from './sampling.mjs';
import { pack } from './packed.mjs';

export const bogosort = {
  pageid: 1201,
  revision: 420143,
  expected: [1, 3, 4],
  js: `let values = 314;
let state = 14;
let sorted = 0;
while (sorted === 0) {
  sorted = 1;
  let scan = values;
  while (scan > 9) {
    const current = scan % 10;
    scan = Math.trunc(scan / 10);
    if (current > scan % 10) {
      sorted = 0;
    }
  }
  if (sorted === 0) {
    let high = 100;
    for (let count = 3; count > 1; count--) {
      const width = Math.trunc(65536 / count);
      let sample = 65536;
      while (sample >= count * width) {
        state = (state * 25173 + 13849) % 65536;
        sample = state;
      }
      const index = Math.trunc(sample / width);
      let low = 1;
      for (let skip = 0; skip < index; skip++) {
        low *= 10;
      }
      const a = Math.trunc(values / high) % 10;
      const b = Math.trunc(values / low) % 10;
      values += (a - b) * (low - high);
      high = Math.trunc(high / 10);
    }
  }
}
while (values > 0) {
  console.log(values % 10);
  values = Math.trunc(values / 10);
}`,
  // Choose one of three cyclic rotations, then one of the two orders
  // for the final pair. Each permutation occurs once in six choices.
  python: `a = 4
b = 1
c = 3
state = 14
again = 1
while again == 1:
    again = 0
    if a > b:
        again = 1
    if b > c:
        again = 1
    if again == 1:
        draw = 65536
        while draw > 65531:
            state = state * 25173
            state = state + 13849
            state = state % 65536
            draw = state
        choice = draw // 10922
        shifts = choice // 2
        while shifts > 0:
            saved = a
            a = b
            b = c
            c = saved
            shifts = shifts - 1
        swap = choice % 2
        if swap == 1:
            saved = b
            b = c
            c = saved
print(a)
print(b)
print(c)`,
};

const cards = [1, 2, 3, 4, 5, 1, 2, 3, 4, 5];
function shuffled(overhand) {
  const draw = sampler();
  let deck = [...cards];
  for (let round = 0; round < 3; round++) {
    const output = [];
    if (overhand) {
      while (deck.length > 0) {
        output.unshift(...deck.splice(0, draw(2) + 1));
      }
    } else {
      const left = deck.splice(0, 5);
      while (left.length + deck.length > 0) {
        const from =
          draw(left.length + deck.length) < left.length ? left : deck;
        output.push(from.shift());
      }
    }
    deck = output;
  }
  return deck;
}

export const cardShuffles = {
  pageid: 10590,
  revision: 414103,
  expected: [...shuffled(false), ...shuffled(true)],
  js: `for (let method = 0; method < 2; method++) {
  let deck = ${pack(cards, 6)};
  let state = 14;
  for (let round = 0; round < 3; round++) {
    let left = deck % 7776;
    let right = Math.trunc(deck / 7776);
    let count = 5;
    let result = 0;
    let place = 1;
    let remaining = 10;
    while (remaining > 0) {
      if (method === 0) {
        const width = Math.trunc(65536 / remaining);
        let sample = 65536;
        while (sample >= width * remaining) {
          state = (state * 25173 + 13849) % 65536;
          sample = state;
        }
        let card = 0;
        if (sample >= count * width) {
          card = right % 6;
          right = Math.trunc(right / 6);
        }
        if (sample < count * width) {
          card = left % 6;
          left = Math.trunc(left / 6);
          count--;
        }
        result += card * place;
        place *= 6;
        remaining--;
      }
      if (method === 1) {
        state = (state * 25173 + 13849) % 65536;
        let size = 1 + Math.trunc(state / 32768);
        if (size > remaining) {
          size = remaining;
        }
        let scale = 6;
        if (size === 2) {
          scale = 36;
        }
        result = result * scale + deck % scale;
        deck = Math.trunc(deck / scale);
        remaining -= size;
      }
    }
    deck = result;
  }
  for (let index = 0; index < 10; index++) {
    console.log(deck % 6);
    deck = Math.trunc(deck / 6);
  }
}`,
  // Keep the source deck intact and move two read cursors for the
  // riffle. Fill output slots from the end for the overhand method.
  python: `method = 0
while method < 2:
    deck = ${pack(cards, 6)}
    state = 14
    rounds = 3
    while rounds > 0:
        low = 1
        high = 7776
        left = 5
        remaining = 10
        result = 0
        place = 1
        if method == 1:
            place = 60466176
        while remaining > 0:
            width = 32768
            limit = 65536
            if method == 0:
                width = 65536 // remaining
                limit = width * remaining
            draw = 65536
            while limit <= draw:
                state = state * 25173
                state = state + 13849
                state = state % 65536
                draw = state
            choice = draw // width
            length = 1
            if method == 1:
                if remaining > 1:
                    length = length + choice
                place = place // 6
                if length == 2:
                    place = place // 6
            output = place
            while length > 0:
                source = low
                if method == 0:
                    if left <= choice:
                        source = high
                        high = high * 6
                    if choice < left:
                        left = left - 1
                        low = low * 6
                    place = place * 6
                if method == 1:
                    low = low * 6
                index = deck // source
                card = index % 6
                term = card * output
                result = result + term
                output = output * 6
                length = length - 1
                remaining = remaining - 1
        deck = result
        rounds = rounds - 1
    while deck > 0:
        card = deck % 6
        print(card)
        deck = deck // 6
    method = method + 1`,
};
