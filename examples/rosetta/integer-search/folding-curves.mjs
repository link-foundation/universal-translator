import { indent } from './primes.mjs';
function turns(fibonacci) {
  if (fibonacci) {
    let word = '0';
    while (word.length < 89) {
      word = [...word].map((bit) => (bit === '0' ? '01' : '0')).join('');
    }
    return [...word].map((bit, i) => (bit === '1' ? 0 : 2 * (i % 2) - 1));
  }
  let folds = [];
  for (let i = 0; i < 7; i++) {
    folds = [...folds, -1, ...[...folds].reverse().map((turn) => -turn)];
  }
  return [...folds, 0];
}
function trace(fibonacci) {
  let x = 0;
  let y = 0;
  let dx = 1;
  let dy = 0;
  const points = [x, y];
  for (const turn of turns(fibonacci)) {
    x += dx;
    y += dy;
    points.push(x, y);
    if (turn !== 0) {
      [dx, dy] = [-turn * dy, turn * dx];
    }
  }
  return points;
}
const dragonTurn = `let odd = step;
while (odd % 2 === 0) {
  odd = Math.trunc(odd / 2);
}
angle = (angle + 4 - odd % 4) % 4;`;
// The ratio 144/377 agrees with phi^-2 for these 90 floors.
const fibonacciTurn = `const before = Math.trunc(step * 144 / 377);
const after = Math.trunc((step + 1) * 144 / 377);
if (before === after) {
  angle = (angle + 1 + 2 * (step % 2)) % 4;
}`;
const reflectFold = `turn = 0 - 1
position = step
middle = 64
while middle > 0:
    if position > middle:
        end = middle * 2
        position = end - position
        turn = 0 - turn
    if position == middle:
        middle = 0
    middle = middle // 2`;
const descendWord = `offset = step - 1
size = 89
prefix = 55
while size > 2:
    suffix = size - prefix
    branch = 0
    if offset < prefix:
        branch = 1
        size = prefix
        prefix = suffix
    if branch == 0:
        offset = offset - prefix
        size = suffix
        prefix = prefix - suffix
turn = 0
if offset == 0:
    parity = step % 2
    twice = parity * 2
    turn = 1 - twice`;

function curve(fibonacci) {
  const length = fibonacci ? 89 : 128;
  return {
    pageid: fibonacci ? 9655 : 1132,
    revision: fibonacci ? 419319 : 419233,
    plot: { kind: 'path' },
    expected: trace(fibonacci),
    js: `let x = 0;
let y = 0;
let angle = 0;
console.log(x);
console.log(y);
for (let step = 1; step <= ${length}; step++) {
  if (angle === 0) {
    x++;
  }
  if (angle === 1) {
    y++;
  }
  if (angle === 2) {
    x--;
  }
  if (angle === 3) {
    y--;
  }
  console.log(x);
  console.log(y);
${indent(fibonacci ? fibonacciTurn : dragonTurn)}
}`,
    python: `step = 1
x = 0
y = 0
dx = 1
dy = 0
print(x)
print(y)
while step <= ${length}:
    x = x + dx
    y = y + dy
    print(x)
    print(y)
${indent(fibonacci ? descendWord : reflectFold)}
    if turn != 0:
        temp = turn * dy
        dy = turn * dx
        dx = 0 - temp
    step = step + 1`,
  };
}
export const dragon = curve(false);
export const fibonacciWord = curve(true);
