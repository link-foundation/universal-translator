// Radians and unit values use 1/20000 internally. The monotone
// inverse comparisons are restricted to the first quadrant.
const direct = [Math.sin, Math.cos, Math.tan].map((f) =>
  Math.round(f(Math.PI / 4) * 100)
);
export const anglePairs = {
  pageid: 814,
  revision: 419133,
  expected: [
    ...direct,
    ...direct,
    ...[Math.asin, Math.acos, Math.atan].flatMap((f) => [
      Math.round(f(0.5) * 100),
      Math.round((f(0.5) * 180) / Math.PI),
    ]),
  ],
  js: `for (let mode = 0; mode < 5; mode++) {
 let low = 0;
 let high = 31416;
 let theta = 15708;
 if (mode === 1) { theta = Math.trunc(45 * 62832 / 180); }
 let running = 1;
 while (running === 1) {
  if (mode > 1) { theta = Math.trunc((low + high) / 2); }
  let term = 20000;
  let sine = 0;
  let cosine = term;
  let sign = 1;
  for (let k = 1; k <= 12; k++) {
   term = Math.trunc((term * theta + 10000 * k) / (20000 * k));
   if (k % 2 === 1) { sine += sign * term; }
   if (k % 2 === 0) {
    sign = 0 - sign;
    cosine += sign * term;
   }
  }
  if (mode < 2) {
   console.log(Math.trunc((sine + 100) / 200));
   console.log(Math.trunc((cosine + 100) / 200));
   console.log(Math.trunc((200 * sine + cosine) / (2 * cosine)));
   running = 0;
  }
  if (mode > 1) {
   let diff = sine - 10000;
   if (mode === 3) { diff = 10000 - cosine; }
   if (mode === 4) { diff = 2 * sine - cosine; }
   if (diff < 0) { low = theta; }
   if (diff > 0 - 1) { high = theta; }
   if (high - low === 1) {
    console.log(Math.trunc((high + 100) / 200));
    console.log(Math.trunc((180 * high + 31416) / 62832));
    running = 0;
   }
  }
 }
}`,
  python: `mode = 0
while mode < 5:
    theta = 15708
    if mode == 1:
        scaled = 62832 * 45
        theta = scaled // 180
    jump = 1
    if mode > 1:
        theta = 0
        jump = 16384
    while jump > 0:
        trial = theta
        if mode > 1:
            trial = theta + jump
        sine = 0
        cosine = 20000
        term = cosine
        sign = 1
        divisor = 20000
        while divisor <= 240000:
            product = term * trial
            term = product // divisor
            change = sign * term
            sine = sine + change
            sign = 0 - sign
            divisor = divisor + 20000
            product = term * trial
            term = product // divisor
            change = sign * term
            cosine = cosine + change
            divisor = divisor + 20000
        if mode < 2:
            rounded = sine + 100
            a = rounded // 200
            rounded = cosine + 100
            b = rounded // 200
            numerator = sine * 200
            rounded = numerator + cosine
            twice = cosine * 2
            c = rounded // twice
            print(a)
            print(b)
            print(c)
        if mode == 2:
            if sine < 10000:
                theta = trial
        if mode == 3:
            if cosine > 10000:
                theta = trial
        if mode == 4:
            twice = sine * 2
            if twice < cosine:
                theta = trial
        jump = jump // 2
    if mode > 1:
        rounded = theta + 100
        radians = rounded // 200
        product = theta * 180
        rounded = product + 31416
        degrees = rounded // 62832
        print(radians)
        print(degrees)
    mode = mode + 1`,
};
