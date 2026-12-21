// Locate superstable cycles of periods 16, 32 and 64 by bisection.
// Compare the quadratic map at critical point 0 with the logistic map
// at critical point 1/2. Split products at four decimal digits.
export const periodRatio = {
  pageid: 11915,
  revision: 418457,
  expected: [467],
  js: `let previous = 0;
let difference = 0;
let period = 16;
let sign = 1;
for (let level = 0; level < 3; level++) {
 let low = 139000000;
 let high = 140000000;
 if (level === 1) {
  low = 140000000;
  high = 140050000;
 }
 if (level === 2) {
  low = 140080000;
  high = 140100000;
 }
 while (high - low > 1) {
  const parameter = Math.trunc((low + high) / 2);
  let x = 0;
  for (let step = 0; step < period; step++) {
   if (x < 0) { x = 0 - x; }
   let right = x;
   for (let stage = 0; stage < 2; stage++) {
    const a = Math.trunc(x / 10000);
    const b = x % 10000;
    const c = Math.trunc(right / 10000);
    const d = right % 10000;
    const cross = a * d + b * c;
    const tail = cross % 10000 * 10000 + b * d;
    x = a * c + Math.trunc(cross / 10000) + Math.trunc((tail + 50000000) / 100000000);
    right = parameter;
   }
   x = 100000000 - x;
  }
  if (sign * x < 0) { low = parameter; }
  if (sign * x > 0 - 1) { high = parameter; }
 }
 const gap = low - previous;
 if (level === 2) {
  console.log(Math.trunc((200 * difference + gap) / (2 * gap)));
 }
 previous = low;
 difference = gap;
 period *= 2;
 sign = 0 - sign;
}`,
  python: `period = 16
last = 0
difference = 0
sign = 1
while period <= 64:
    low = 356000000
    high = 356800000
    if period == 32:
        low = 356900000
        high = 356950000
    if period == 64:
        low = 356970000
        high = 356985000
    span = high - low
    while span > 1:
        half = span // 2
        trial = low + half
        x = 50000000
        step = 0
        while step < period:
            other = 100000000 - x
            stage = 0
            while stage < 2:
                a = x // 10000
                b = x % 10000
                c = other // 10000
                d = other % 10000
                base = a * c
                left = b * c
                right = a * d
                cross = left + right
                middle = cross // 10000
                remainder = cross % 10000
                scaled = remainder * 10000
                tail = b * d
                total = scaled + tail
                rounded = total + 50000000
                carry = rounded // 100000000
                x = base + middle
                x = x + carry
                other = trial
                stage = stage + 1
            step = step + 1
        delta = x - 50000000
        test = delta * sign
        if test < 0:
            low = trial
        if test == 0:
            high = trial
        if test > 0:
            high = trial
        span = high - low
    gap = low - last
    if period == 64:
        scaled = difference * 100
        half = gap // 2
        total = scaled + half
        ratio = total // gap
        print(ratio)
    last = low
    difference = gap
    sign = 0 - sign
    period = period * 2`,
};
