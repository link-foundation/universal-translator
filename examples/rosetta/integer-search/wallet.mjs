import { pack } from './packed.mjs';

const wallets = [
  [1, 2, 3, 4, 5],
  [1, 1, 2, 3, 3, 4, 5],
  [1, 2, 3, 4, 5, 5, 5, 5, 15, 15, 10, 10, 10, 10, 25, 100],
];
const targets = [6, 6, 40];

// Count subsets by total and size. Inserting a new coin in every possible
// position counts permutations even if another coin has the same value.
function count(coins, group) {
  const goal = targets[group];
  const rows = Array.from({ length: goal + 1 }, () => new Map());
  rows[0].set(0, { sets: 1, orders: 1, mask: 0 });
  for (const [index, coin] of coins.entries()) {
    for (let n = goal; n >= coin; n--) {
      for (const [size, prior] of rows[n - coin]) {
        const next = rows[n].get(size + 1) ?? {
          sets: 0,
          orders: 0,
          mask: Infinity,
        };
        next.sets += prior.sets;
        next.orders += prior.orders * (size + 1);
        next.mask = Math.min(next.mask, prior.mask + 2 ** index);
        rows[n].set(size + 1, next);
      }
    }
  }
  const matches = [...rows[goal].values()];
  const mask = Math.min(...matches.map((m) => m.mask));
  const pairs = coins.flatMap((coin, i) =>
    Math.trunc(mask / 2 ** i) % 2 ? [i, coin] : []
  );
  return [
    pairs.length / 2,
    ...pairs,
    matches.reduce((s, m) => s + m.orders, 0),
    matches.reduce((s, m) => s + m.sets, 0),
  ];
}

// Discard only the final 100 coin, which alone exceeds 40. The remaining
// lists fit in two seven-digit hexadecimal groups and one final coin.
const [first, second, third] = wallets.map((row) => pack(row.slice(0, 7), 16));
const high = pack(wallets[2].slice(7, 14), 16);
const last = wallets[2][14];
const advance = `let coin = packed % 16;
if (index === 14) {
  coin = packed;
}
packed = Math.trunc(packed / 16);
if (index === 6) {
  packed = ${high};
}
if (index === 13) {
  packed = ${last};
}`;

export const wallet = {
  pageid: 13343,
  revision: 420807,
  expected: wallets.flatMap(count),
  // Only the trailing ones and the first zero change on a binary increment.
  js: `let group = 0;
while (group < 3) {
  let initial = ${first};
  let limit = 32;
  let goal = 6;
  if (group === 1) {
    initial = ${second};
    limit = 128;
  }
  if (group === 2) {
    initial = ${third};
    limit = 32768;
    goal = 40;
  }
  let sets = 0;
  let orders = 0;
  let amount = 0;
  let size = 0;
  let mask = 1;
  while (mask < limit) {
    let packed = initial;
    let index = 0;
    let bits = mask;
    while (bits % 2 === 0) {
      ${advance.replaceAll('\n', '\n      ')}
      amount -= coin;
      size--;
      bits = Math.trunc(bits / 2);
      index++;
    }
    bits = packed % 16;
    if (index === 14) {
      bits = packed;
    }
    amount += bits;
    size++;
    if (amount === goal) {
      if (sets === 0) {
        console.log(size);
        packed = initial;
        index = 0;
        bits = mask;
        while (bits > 0) {
          ${advance.replaceAll('\n', '\n          ')}
          if (bits % 2 === 1) {
            console.log(index);
            console.log(coin);
          }
          index++;
          bits = Math.trunc(bits / 2);
        }
      }
      sets++;
      let factor = size;
      let ways = 1;
      while (factor > 1) {
        ways *= factor;
        factor--;
      }
      orders += ways;
    }
    mask++;
  }
  console.log(orders);
  console.log(sets);
  group++;
}`,
  // Fix the upper eight bits, then enumerate the first seven independently.
  python: `sample = 0
while sample < 3:
    lowcoins = ${first}
    cutoff = 32
    target = 6
    if sample == 1:
        lowcoins = ${second}
        cutoff = 128
    if sample == 2:
        lowcoins = ${third}
        cutoff = 128
        target = 40
    unordered = 0
    ordered = 0
    upper = 0
    while upper < 256:
        subtotal = 0
        used = 0
        rest = upper
        digits = ${high}
        place = 0
        while rest > 0:
            if place == 7:
                digits = ${last}
            work = rest % 2
            if work == 1:
                work = digits % 16
                if place == 7:
                    work = digits
                subtotal = subtotal + work
                used = used + 1
            rest = rest // 2
            digits = digits // 16
            place = place + 1
        lower = 0
        if subtotal > target:
            lower = cutoff
        while lower < cutoff:
            total = subtotal
            number = used
            digits = lowcoins
            rest = lower
            while rest > 0:
                work = rest % 2
                if work == 1:
                    work = digits % 16
                    total = total + work
                    number = number + 1
                rest = rest // 2
                digits = digits // 16
            if total == target:
                if unordered == 0:
                    print(number)
                    rest = upper * 128
                    rest = rest + lower
                    digits = lowcoins
                    place = 0
                    while rest > 0:
                        if place == 7:
                            digits = ${high}
                        if place == 14:
                            digits = ${last}
                        work = rest % 2
                        if work == 1:
                            work = digits % 16
                            if place == 14:
                                work = digits
                            print(place)
                            print(work)
                        place = place + 1
                        digits = digits // 16
                        rest = rest // 2
                unordered = unordered + 1
                work = 1
                while number > 0:
                    work = work * number
                    number = number - 1
                ordered = ordered + work
            lower = lower + 1
        upper = upper + 1
        if sample < 2:
            upper = 256
    print(ordered)
    print(unordered)
    sample = sample + 1`,
};
