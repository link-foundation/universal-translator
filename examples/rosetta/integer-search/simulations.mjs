import { sampler } from './sampling.mjs';

const games = 1000;
const draw = sampler();
let stays = 0;
for (let i = 0; i < games; i++) {
  const outcome = draw(18);
  if (outcome % 3 === Math.floor(outcome / 3) % 3) {
    stays++;
  }
}

export const monty = {
  pageid: 1316,
  revision: 420062,
  expected: [games, stays, games - stays],
  // Each outcome specifies a prize door, a first choice and a fair
  // tie-break for the host if both remaining doors hide goats.
  js: `let state = 14;
let kept = 0;
let changed = 0;
let games = 0;
while (games < ${games}) {
  state = (state * 25173 + 13849) % 65536;
  if (state < 65520) {
    const outcome = Math.trunc(state / 3640);
    const prize = outcome % 3;
    const guess = Math.trunc(outcome / 3) % 3;
    let host = 3 - prize - guess;
    if (prize === guess) {
      host = (guess + 1 + Math.trunc(outcome / 9)) % 3;
    }
    const other = 3 - guess - host;
    if (guess === prize) {
      kept++;
    }
    if (other === prize) {
      changed++;
    }
    games++;
  }
}
console.log(games);
console.log(kept);
console.log(changed);`,
  // Try the preferred door first. If it conceals the prize, reveal
  // the only other unchosen door.
  python: `state = 14
stay = 0
switches = 0
count = 0
while count < ${games}:
    step = state * 25173
    step = step + 13849
    state = step % 65536
    if state < 65520:
        play = state // 3640
        car = play % 3
        rest = play // 3
        chosen = rest % 3
        coin = rest // 3
        start = chosen + coin
        start = start + 1
        opened = start % 3
        if opened == car:
            left = 3 - chosen
            opened = left - car
        remaining = 3 - opened
        remaining = remaining - chosen
        if remaining == car:
            switches = switches + 1
        if chosen == car:
            stay = stay + 1
        count = count + 1
print(count)
print(stay)
print(switches)`,
};

const sizes = [10, 100, 1000];
const estimates = sizes.flatMap((n) => {
  const drawPoint = sampler();
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const x = drawPoint(4096) - 2048;
    const y = drawPoint(4096) - 2048;
    hits += Number(Math.hypot(x, y) <= 2048);
  }
  return [n, 4 * hits, n];
});

export const monteCarlo = {
  pageid: 1391,
  revision: 419348,
  expected: estimates,
  js: `function hits(limit) {
  let state = 14;
  let inside = 0;
  for (let i = 0; i < limit; i++) {
    state = (state * 25173 + 13849) % 65536;
    const x = Math.trunc(state / 16) - 2048;
    state = (state * 25173 + 13849) % 65536;
    const y = Math.trunc(state / 16) - 2048;
    if (x * x + y * y <= 4194304) {
      inside++;
    }
  }
  return inside;
}
for (let size = 10; size <= 1000; size *= 10) {
  const count = hits(size);
  console.log(size);
  console.log(4 * count);
  console.log(size);
}`,
  // One continuous run. Count misses and report prefix estimates.
  python: `state = 14
misses = 0
index = 0
report = 10
while index < 1000:
    step = state * 25173
    step = step + 13849
    state = step % 65536
    column = state // 16
    x = 2048 - column
    step = state * 25173
    step = step + 13849
    state = step % 65536
    row = state // 16
    y = 2048 - row
    square = x * x
    remaining = 4194304 - square
    vertical = y * y
    if vertical > remaining:
        misses = misses + 1
    index = index + 1
    if index == report:
        hits = index - misses
        numerator = hits * 4
        print(index)
        print(numerator)
        print(index)
        report = report * 10`,
};
