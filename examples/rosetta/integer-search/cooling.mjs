import { sequence } from './primes.mjs';

export const cooling = {
  pageid: 6758,
  revision: 415418,
  expected: [2, 5, 10].flatMap((h) =>
    sequence(100 / h + 1, 0).flatMap((n) => [
      h,
      n * h,
      200 + Math.round(800 * (1 - 0.07 * h) ** n),
      200 + Math.round(800 * Math.exp(-0.07 * n * h)),
    ])
  ),
  // Store temperatures in hundred-thousandths. For the analytical
  // comparison evaluate exp(−0.07t/16) by a nested Taylor series and
  // square four times in millionths, splitting products at base 1000.
  js: `for (let sample = 0; sample < 3; sample++) {
  let step = 2;
  if (sample === 1) {
    step = 5;
  }
  if (sample === 2) {
    step = 10;
  }
  let temperature = 10000000;
  let time = 0;
  while (time <= 100) {
    let factor = 1000000;
    for (let degree = 10; degree > 0; degree--) {
      const term = Math.trunc((factor * 7 * time + 800 * degree) / (1600 * degree));
      factor = 1000000 - term;
    }
    for (let power = 0; power < 4; power++) {
      const high = Math.trunc(factor / 1000);
      const low = factor % 1000;
      const tail = low * (2000 * high + low);
      factor = high * high + Math.trunc((tail + 500000) / 1000000);
    }
    console.log(step);
    console.log(time);
    console.log(Math.trunc((temperature + 5000) / 10000));
    console.log(200 + Math.trunc((8 * factor + 5000) / 10000));
    const drop = (temperature - 2000000) * 7 * step;
    temperature -= Math.trunc((drop + 49) / 100);
    time += step;
  }
}`,
  // Track the temperature excess above ambient. Compute
  // the ratio exp(−0.07h) for each step size h.
  python: `sample = 0
while sample < 3:
    step = 2
    if sample == 1:
        step = 5
    if sample == 2:
        step = 10
    change = step * 7
    ratio = 100 - change
    degree = 12
    factor = 1000000
    while degree > 0:
        term = factor * change
        half = degree * 50
        term = term + half
        divisor = degree * 100
        term = term // divisor
        factor = 1000000 - term
        degree = degree - 1
    high = factor // 1000
    low = factor % 1000
    excess = 8000000
    decay = 1000000
    time = 0
    while time <= 100:
        rounded = excess + 5000
        rounded = rounded // 10000
        computed = rounded + 200
        exact = decay * 8
        exact = exact + 5000
        exact = exact // 10000
        exact = exact + 200
        print(step)
        print(time)
        print(computed)
        print(exact)
        excess = excess * ratio
        excess = excess + 50
        excess = excess // 100
        a = decay // 1000
        b = decay % 1000
        first = high * b
        second = low * a
        cross = first + second
        tail = cross * 1000
        last = low * b
        tail = tail + last
        tail = tail + 500000
        tail = tail // 1000000
        leading = high * a
        decay = leading + tail
        time = time + step
    sample = sample + 1`,
};
