// Both hourglasses start at time zero. Search plans with three
// further opportunities to flip either, both or neither.
export const hourglasses = {
  pageid: 13332,
  revision: 416752,
  expected: [0, 3, 4, 1, 7, 2, 8, 2, 9],
  // Advance directly to the next emptying event.
  js: `let plan = 0;
let solved = 0;
while (plan < 64) {
  let shortGlass = 4;
  let longGlass = 7;
  let time = 0;
  let events = 0;
  let path = 0;
  let weight = 16;
  while (events < 4) {
    let delay = 10;
    if (shortGlass > 0) {
      delay = shortGlass;
    }
    if (longGlass > 0 && longGlass < delay) {
      delay = longGlass;
    }
    if (shortGlass > 0) {
      shortGlass -= delay;
    }
    if (longGlass > 0) {
      longGlass -= delay;
    }
    time += delay;
    if (events < 3) {
      const action = Math.trunc(plan / weight) % 4;
      if (action % 2 === 1) {
        shortGlass = 4 - shortGlass;
      }
      if (action > 1) {
        longGlass = 7 - longGlass;
      }
      path = path * 100 + time * 10 + action;
      weight = Math.trunc(weight / 4);
    }
    events++;
  }
  if (time === 9) {
    solved = path;
    plan = 64;
  }
  plan++;
}
console.log(0);
console.log(3);
for (let place = 100000; place > 0; place = Math.trunc(place / 10)) {
  console.log(Math.trunc(solved / place) % 10);
}
console.log(9);`,
  // Simulate each minute and allow actions only when a running glass
  // reaches zero. Record the timestamps independently of the actions.
  python: `candidate = 0
answer = 0
times = 0
while candidate < 64:
    small = 4
    large = 7
    minute = 0
    flips = 16
    schedule = 0
    while minute < 9:
        minute = minute + 1
        event = 0
        if small > 0:
            small = small - 1
            if small == 0:
                event = 1
        if large > 0:
            large = large - 1
            if large == 0:
                event = 1
        if event == 1:
            if flips == 0:
                if minute == 9:
                    answer = candidate
                    times = schedule
                    candidate = 64
                minute = 9
            if flips > 0:
                schedule = schedule * 10
                schedule = schedule + minute
                code = candidate // flips
                action = code % 4
                left = action % 2
                if left == 1:
                    small = 4 - small
                if action > 1:
                    large = 7 - large
                flips = flips // 4
    candidate = candidate + 1
start = 0
both = 3
print(start)
print(both)
scale = 100
mask = 16
while mask > 0:
    time = times // scale
    times = times % scale
    code = answer // mask
    answer = answer % mask
    print(time)
    print(code)
    scale = scale // 10
    mask = mask // 4
stop = 9
print(stop)`,
};
