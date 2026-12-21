const slope = (time, y) => 5 * time * Math.round(Math.sqrt(y));
const expected = [];
let value = 1000000;
for (let step = 0; step <= 100; step++) {
  if (step % 10 === 0) {
    const t = step / 10;
    expected.push(t, value, value - 62500 * (4 + t * t) ** 2);
  }
  if (step < 100) {
    const t = 2 * step;
    const a = slope(t, value);
    const b = slope(t + 1, value + Math.floor(a / 2));
    const c = slope(t + 1, value + Math.floor(b / 2));
    const d = slope(t + 2, value + c);
    value += Math.round((a + 2 * b + 2 * c + d) / 6);
  }
}

export const rungeKutta = {
  pageid: 8572,
  revision: 418291,
  expected,
  js: `let y = 1000000;
let root = 1000;
for (let step = 0; step <= 100; step++) {
  if (step % 10 === 0) {
    const t = Math.trunc(step / 10);
    const term = t * t + 4;
    console.log(t);
    console.log(y);
    console.log(y - term * term * 62500);
  }
  if (step < 100) {
    let delta = 0;
    let sum = 0;
    for (let stage = 0; stage < 4; stage++) {
      let time = 2 * step + 1;
      let argument = y + Math.trunc(delta / 2);
      let weight = 2;
      if (stage === 0) {
        time--;
        weight = 1;
      }
      if (stage === 3) {
        time++;
        argument = y + delta;
        weight = 1;
      }
      root += 1000;
      while (root * root > argument) {
        root = Math.trunc((root + Math.trunc(argument / root)) / 2);
      }
      if (argument - root * root > root) {
        root++;
      }
      delta = 5 * time * root;
      sum += weight * delta;
    }
    y += Math.trunc((sum + 3) / 6);
  }
}`,
  python: `y = 1000000
t = 0
error = 0
print(t)
print(y)
print(error)
while t < 10:
    clock = 20 * t
    index = 0
    while index < 10:
        stage = 0
        change = 0
        total = 3
        while stage < 4:
            shift = change // 2
            offset = 1
            if stage == 0:
                offset = 0
            if stage == 3:
                offset = 2
                shift = change
            target = y + shift
            high = 30000
            low = 0
            gap = high - low
            while gap > 1:
                pair = high + low
                mid = pair // 2
                square = mid * mid
                edge = square - mid
                if edge < target:
                    low = mid
                if edge > target:
                    high = mid
                if edge == target:
                    high = mid
                gap = high - low
            time = clock + offset
            scale = time * 5
            change = scale * low
            total = total + change
            if offset == 1:
                total = total + change
            stage = stage + 1
        increment = total // 6
        y = y + increment
        clock = clock + 2
        index = index + 1
    t = t + 1
    square = t * t
    term = square + 4
    product = term * term
    exact = product * 62500
    error = y - exact
    print(t)
    print(y)
    print(error)`,
};
