// Annual frequencies use 365 days, 52 complete weeks and 12 months.
// A zero marks an impossible saving larger than the interval per run.
const interval = [1, 5, 30, 60, 300, 1800, 3600, 21600, 86400];
const frequency = [18250, 1825, 365, 52, 12, 1];
export const timeBudget = {
  pageid: 14047,
  revision: 417740,
  expected: interval.flatMap((seconds) =>
    frequency.map((times) =>
      seconds * times > 31536000 ? 0 : seconds * times * 5
    )
  ),
  js: `let saved = 1;
for (let row = 0; row < 9; row++) {
  for (let column = 0; column < 6; column++) {
    let calls = 365;
    if (column === 0) { calls *= 50; }
    if (column === 1) { calls *= 5; }
    if (column === 3) { calls = Math.trunc(365 / 7); }
    if (column === 4) { calls = 12; }
    if (column === 5) { calls = 1; }
    let budget = 0;
    if (saved <= Math.trunc(31536000 / calls)) {
      budget = saved * calls * 5;
    }
    console.log(budget);
  }
  if (row < 6) {
    if (row % 3 === 0) { saved *= 5; }
    if (row % 3 === 1) { saved *= 6; }
    if (row % 3 === 2) { saved *= 2; }
  }
  if (row === 6) { saved *= 6; }
  if (row === 7) { saved *= 4; }
}`,
  python: `unit = 1
while unit <= 3600:
    part = 0
    while part < 3:
        seconds = unit
        if part == 1:
            seconds = seconds * 5
            if unit == 3600:
                seconds = seconds + unit
        if part == 2:
            seconds = seconds * 30
            if unit == 3600:
                seconds = 86400
        daily = seconds * 1825
        fast = 0
        medium = 0
        if seconds <= 1728:
            fast = daily * 50
        if seconds <= 17280:
            medium = daily * 5
        weekly = seconds * 260
        monthly = seconds * 60
        yearly = seconds * 5
        print(fast)
        print(medium)
        print(daily)
        print(weekly)
        print(monthly)
        print(yearly)
        part = part + 1
    unit = unit * 60`,
};
