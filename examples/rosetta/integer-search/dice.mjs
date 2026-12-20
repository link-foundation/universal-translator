import { sequence } from './primes.mjs';

// Direct convolution supplies the independent exact distribution.
function distribution(count, sides) {
  let ways = [1];
  for (let i = 0; i < count; i++) {
    const row = Array(ways.length + sides).fill(0);
    for (const [score, n] of ways.entries()) {
      for (const face of sequence(sides)) {
        row[score + face] += n;
      }
    }
    ways = row;
  }
  return ways;
}

const games = [
  [9, 4, 6, 6],
  [5, 10, 6, 7],
];
const split = (value) => [Math.trunc(value / 10000), value % 10000];
const expected = games.flatMap(([n, a, m, b]) => {
  const first = distribution(n, a);
  const second = distribution(m, b);
  let wins = 0;
  let total = 0;
  for (const [i, x] of first.entries()) {
    for (const [j, y] of second.entries()) {
      total += x * y;
      if (i > j) {
        wins += x * y;
      }
    }
  }
  return [...split(wins), ...split(total)];
});

export const dice = {
  pageid: 10496,
  revision: 417242,
  expected,
  // Inclusion-exclusion for bounded compositions. For the second
  // player, add an unbounded slack term to count totals below score.
  // Skip impossible point scores before computing binomial terms. The
  // uncancelled numerator can overflow a C int even when ways is zero.
  // Split products in base 10000 before forming the full win count.
  js: `for (let game = 0; game < 2; game++) {
  let high = 0;
  let low = 0;
  let whole = 0;
  let tail = 1;
  for (let score = 1; score <= 50; score++) {
    let first = 0;
    for (let player = 0; player <= 1; player++) {
      let dice = 9;
      let faces = 4;
      if (game === 1) {
        dice = 5;
        faces = 10;
      }
      if (player === 1) {
        dice = 6;
        faces = 6 + game;
      }
      if (score === 1) {
        for (let index = 0; index < dice; index++) {
          tail *= faces;
          whole = whole * faces + Math.trunc(tail / 10000);
          tail = tail % 10000;
        }
      }
      const degree = dice - 1 + player;
      let limit = score - 1;
      if (player === 0 && score > dice * faces) {
        limit = 0;
      }
      if (player === 1 && limit > dice * faces) {
        limit = dice * faces;
      }
      let ways = 0;
      let coefficient = 1;
      let sign = 1;
      for (let k = 0; k <= dice; k++) {
        const top = limit - faces * k;
        if (top >= degree) {
          let choose = 1;
          for (let j = 1; j <= degree; j++) {
            choose = Math.trunc(choose * (top - j + 1) / j);
          }
          ways += sign * coefficient * choose;
        }
        coefficient = Math.trunc(coefficient * (dice - k) / (k + 1));
        sign = 0 - sign;
      }
      if (player === 0) {
        first = ways;
      } else {
        low += first * (ways % 10000);
        high += first * Math.trunc(ways / 10000) + Math.trunc(low / 10000);
        low = low % 10000;
      }
    }
  }
  console.log(high);
  console.log(low);
  console.log(whole);
  console.log(tail);
}`,
  // Reflect each distribution around its midpoint. Scan in ascending
  // order, adding ties to the running total only after counting wins.
  python: `game = 0
while game < 2:
    high = 0
    low = 0
    first = 0
    below = 0
    score = 1
    while score <= 50:
        player = 0
        while player < 2:
            dice = 6
            faces = 6 + game
            if player == 0:
                dice = 9
                faces = 4
                if game == 1:
                    dice = 5
                    faces = 10
            maximum = dice * faces
            slack = maximum - score
            start = score - dice
            if start < slack:
                slack = start
            ways = 0
            sign = 1
            omitted = 0
            sentinel = 0 - 1
            while slack > sentinel:
                choose = 1
                index = 1
                while index < dice:
                    factor = slack + index
                    product = choose * factor
                    choose = product // index
                    index = index + 1
                index = 0
                while index < omitted:
                    factor = dice - index
                    product = choose * factor
                    index = index + 1
                    choose = product // index
                term = sign * choose
                ways = ways + term
                sign = 0 - sign
                omitted = omitted + 1
                slack = slack - faces
            if player == 0:
                first = first + ways
                part = below % 10000
                product = ways * part
                low = low + product
                carry = low // 10000
                high = high + carry
                low = low % 10000
                part = below // 10000
                product = ways * part
                high = high + product
            if player == 1:
                below = below + ways
            player = player + 1
        score = score + 1
    print(high)
    print(low)
    part = first // 10000
    high = part * below
    part = first % 10000
    product = part * below
    carry = product // 10000
    high = high + carry
    low = product % 10000
    print(high)
    print(low)
    game = game + 1`,
};
