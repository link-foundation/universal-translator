import { sampler } from './sampling.mjs';

function chaosPoints() {
  const draw = sampler();
  let x = 500 + draw(1024);
  let y = draw(512);
  const points = [x, y];
  for (let i = 0; i < 1023; i++) {
    const [u, v] = [
      [0, 0],
      [2000, 0],
      [1000, 1732],
    ][draw(3)];
    x = Math.floor((u + x) / 2);
    y = Math.floor((v + y) / 2);
    points.push(x, y);
  }
  return points;
}
export const chaosGame = {
  pageid: 10962,
  revision: 420472,
  plot: { kind: 'dots' },
  expected: chaosPoints(),
  js: `let state = (14 * 25173 + 13849) % 65536;
let x = 500 + Math.trunc(state / 64);
state = (state * 25173 + 13849) % 65536;
let y = Math.trunc(state / 128);
console.log(x);
console.log(y);
for (let point = 1; point < 1024; point++) {
  let draw = 65536;
  while (draw >= 65535) {
    state = (state * 25173 + 13849) % 65536;
    draw = state;
  }
  const corner = Math.trunc(draw / 21845);
  let u = 0;
  let v = 0;
  if (corner === 1) {
    u = 2000;
  }
  if (corner === 2) {
    u = 1000;
    v = 1732;
  }
  x = Math.trunc((x + u) / 2);
  y = Math.trunc((y + v) / 2);
  console.log(x);
  console.log(y);
}`,
  python: `state = 14
x = 0
y = 0
count = 0
while count < 1025:
    state = state * 25173
    state = state + 13849
    state = state % 65536
    accept = 1
    if count > 1:
        if state == 65535:
            accept = 0
    if accept == 1:
        if count == 0:
            x = state // 64
            x = x + 500
        if count == 1:
            y = state // 128
        if count > 1:
            x = x // 2
            y = y // 2
            if 21845 <= state:
                x = x + 1000
            if 43690 <= state:
                x = x - 500
                y = y + 866
        if count > 0:
            print(x)
            print(y)
        count = count + 1`,
};

function fernPoints() {
  const draw = sampler();
  const maps = [
    [0, 0, 0, 16, 0],
    [85, 4, -4, 85, 16000],
    [20, -26, 23, 22, 16000],
    [-15, 28, 26, 24, 4400],
  ];
  const points = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < 1024; i++) {
    const sample = draw(100);
    const index = [1, 86, 93, 100].findIndex((upper) => sample < upper);
    const [a, b, c, d, e] = maps[index];
    [x, y] = [
      Math.floor((a * x + b * y) / 100),
      Math.floor((c * x + d * y) / 100) + e,
    ];
    points.push(x, y);
  }
  return points;
}
export const fern = {
  pageid: 10963,
  revision: 420407,
  plot: { kind: 'dots' },
  expected: fernPoints(),
  js: `let state = 14;
let x = 0;
let y = 0;
let count = 0;
while (count < 1024) {
  state = (state * 25173 + 13849) % 65536;
  if (state < 65500) {
    const choice = Math.trunc(state / 655);
    let u = 0;
    let v = 16 * y;
    if (choice > 0) {
      u = 85 * x + 4 * y;
      v = 85 * y - 4 * x + 1600000;
    }
    if (choice > 85) {
      u = 20 * x - 26 * y;
      v = 23 * x + 22 * y + 1600000;
    }
    if (choice > 92) {
      u = 28 * y - 15 * x;
      v = 26 * x + 24 * y + 440000;
    }
    x = Math.trunc((u + 4000000) / 100) - 40000;
    y = Math.trunc(v / 100);
    console.log(x);
    console.log(y);
    count++;
  }
}`,
  // Conjugate each transform by translating the x origin four units.
  python: `state = 14
x = 40000
y = 0
count = 0
while count < 1024:
    state = state * 25173
    state = state + 13849
    state = state % 65536
    if state < 65500:
        u = 4000000
        v = 16 * y
        if 655 <= state:
            a = 85 * x
            b = 4 * y
            u = a + b
            u = u + 600000
            a = 85 * y
            b = 4 * x
            v = a - b
            v = v + 1760000
        if 56330 <= state:
            a = 20 * x
            b = 26 * y
            u = a - b
            u = u + 3200000
            a = 23 * x
            b = 22 * y
            v = a + b
            v = v + 680000
        if 60915 <= state:
            a = 28 * y
            b = 15 * x
            u = a - b
            u = u + 4600000
            a = 26 * x
            b = 24 * y
            v = a + b
            v = v - 600000
        x = u // 100
        y = v // 100
        point = x - 40000
        print(point)
        print(y)
        count = count + 1`,
};
