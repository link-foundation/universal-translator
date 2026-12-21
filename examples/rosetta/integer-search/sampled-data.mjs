import { sampler } from './sampling.mjs';

const draw = sampler();
const points = [];
while (points.length < 200) {
  const x = draw(31) - 15;
  const y = draw(31) - 15;
  const radius = Math.hypot(x, y);
  if (radius >= 10 && radius <= 15) {
    points.push(x, y);
  }
}

export const annulus = {
  pageid: 5737,
  revision: 419307,
  expected: points,
  js: `let state = 14;
let count = 0;
while (count < 100) {
  let first = 65536;
  let second = 65536;
  while (first >= 65534) {
    state = (state * 25173 + 13849) % 65536;
    first = state;
  }
  while (second >= 65534) {
    state = (state * 25173 + 13849) % 65536;
    second = state;
  }
  const x = Math.trunc(first / 2114) - 15;
  const y = Math.trunc(second / 2114) - 15;
  const distance = x * x + y * y;
  if (distance >= 100 && distance <= 225) {
    console.log(x);
    console.log(y);
    count++;
  }
}`,
  // Stream the coordinates one at a time. Restrict y squared using x.
  python: `state = 14
count = 0
waiting = 0
x = 0
while count < 100:
    step = state * 25173
    step = step + 13849
    state = step % 65536
    if state < 65534:
        bucket = state // 2114
        value = bucket - 15
        if waiting == 1:
            square = x * x
            lower = 100 - square
            upper = 225 - square
            test = value * value
            if lower <= test:
                if test <= upper:
                    print(x)
                    print(value)
                    count = count + 1
        if waiting == 0:
            x = value
        waiting = 1 - waiting`,
};

const next = sampler();
const chosen = new Set();
while (chosen.size < 20) {
  chosen.add(next(20) + 1);
}
export const withoutReplacement = {
  pageid: 13821,
  revision: 420830,
  expected: [...chosen],
  js: `let state = 14;
let seen = 0;
let count = 0;
while (count < 20) {
  state = (state * 25173 + 13849) % 65536;
  if (state < 65520) {
    const index = Math.trunc(state / 3276);
    let place = 1;
    for (let bit = 0; bit < index; bit++) {
      place *= 2;
    }
    if (Math.trunc(seen / place) % 2 === 0) {
      seen += place;
      console.log(index + 1);
      count++;
    }
  }
}`,
  // Clear the corresponding entry in the remaining pool of twenty bits.
  python: `state = 14
pool = 1048575
while pool > 0:
    temp = state * 25173
    temp = temp + 13849
    state = temp % 65536
    if state < 65520:
        position = state // 3276
        value = position + 1
        search = pool
        weight = 1
        while position > 0:
            weight = weight * 2
            search = search // 2
            position = position - 1
        unused = search % 2
        if unused == 1:
            print(value)
            pool = pool - weight`,
};

const digit = sampler();
const digits = Array.from({ length: 1000 }, () => digit(10)).join('');
const windows = Array.from({ length: 996 }, (_, i) =>
  Number(digits.slice(i, i + 5))
).filter((x) => x >= 10000);
export const adjacentDigits = {
  pageid: 13900,
  revision: 420713,
  expected: [Math.max(...windows), Math.min(...windows)],
  js: `let state = 14;
let count = 0;
let window = 0;
let largest = 0;
let smallest = 100000;
while (count < 1000) {
  state = (state * 25173 + 13849) % 65536;
  if (state < 65530) {
    const digit = Math.trunc(state / 6553);
    window = (window % 10000) * 10 + digit;
    count++;
    if (window >= 10000) {
      if (window > largest) {
        largest = window;
      }
      if (window < smallest) {
        smallest = window;
      }
    }
  }
}
console.log(largest);
console.log(smallest);`,
  // Shift four separate positions, then evaluate the candidate directly.
  python: `state = 14
index = 0
a = 0
b = 0
c = 0
d = 0
high = 0
low = 100000
while index < 1000:
    step = state * 25173
    step = step + 13849
    state = step % 65536
    if state < 65530:
        e = state // 6553
        if a > 0:
            value = a * 10000
            term = b * 1000
            value = value + term
            term = c * 100
            value = value + term
            term = d * 10
            value = value + term
            value = value + e
            if value > high:
                high = value
            if value < low:
                low = value
        a = b
        b = c
        c = d
        d = e
        index = index + 1
print(high)
print(low)`,
};
