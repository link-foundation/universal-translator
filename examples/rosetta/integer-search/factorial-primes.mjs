import { endrow, rows } from './text-rows.mjs';

// Exhaustive trial division remains an independent behavioral check.
export const factorialByTrial = `function prime(high, low) {
  if (high === 0) {
    if (low < 2) {
      return 0;
    }
  }
  let d = 2;
  let step = 1;
  let upper = 0;
  while (upper <= high) {
    let part = d * (d % 1000);
    upper = d * Math.trunc(d / 1000) + Math.trunc(part / 1000);
    if (upper > high) {
      return 1;
    }
    if (upper === high) {
      if (part % 1000 > low) {
        return 1;
      }
    }
    if (((high % d) * 1000 + low) % d === 0) {
      return 0;
    }
    d += step;
    step = 2;
  }
  return 1;
}
function digits(value, place) {
  while (place <= Math.trunc(value / 10)) {
    place *= 10;
  }
  while (place > 0) {
    console.log(48 + Math.trunc(value / place) % 10);
    place = Math.trunc(place / 10);
  }
}
let top = 0;
let bottom = 1;
let n = 1;
let found = 0;
while (found < 10) {
  bottom *= n;
  top = top * n + Math.trunc(bottom / 1000);
  bottom %= 1000;
  for (let delta = -1; delta <= 1; delta += 2) {
    let low = bottom + delta;
    let high = top;
    if (low < 0) {
      high--;
      low += 1000;
    }
    if (low >= 1000) {
      high++;
      low -= 1000;
    }
    if (prime(high, low) === 1) {
      digits(n, 1);
      console.log(33);
      console.log(44 - delta);
      console.log(49);
      console.log(61);
      if (high > 0) {
        digits(high, 1);
        digits(low, 100);
      } else {
        digits(low, 1);
      }
      console.log(${endrow});
      found++;
    }
  }
  n++;
}`;

// For n >= 3 neither neighbour of n! is divisible by 2 or 3.
// For n = 1, 2 the only candidates above one are 2 and 3 themselves.
// Test both 6k-1 and 6k+1 whenever the smaller divisor d has d² <= N.
// The second divisor remains proper because d+2 < d² for d >= 5.
//
// With N = 1000*high + low, compare floor((d²+999-low)/1000)
// to high. Splitting d before squaring keeps all products in signed
// 32 bits, even on the final pass where d can exceed 295000.
// Unlike the incremental square in Python, recompute it from d.
// Emit the index, upper limb and lower limb through one digit loop.
// Only the low limb following a nonzero upper limb needs zero padding.
const factorialSearch = `let top = 0;
let bottom = 1;
let n = 1;
let found = 0;
while (found < 10) {
  bottom *= n;
  top = top * n + Math.trunc(bottom / 1000);
  bottom %= 1000;
  let delta = -1;
  while (delta <= 1) {
    let low = bottom + delta;
    let high = top;
    if (low < 0) {
      high--;
      low += 1000;
    }
    if (low >= 1000) {
      high++;
      low -= 1000;
    }
    let valid = 1;
    if (high === 0 && low < 2) {
      valid = 0;
    }
    let d = 5;
    while (valid === 1 && d * Math.trunc(d / 1000) + Math.trunc((d * (d % 1000) + 999 - low) / 1000) <= high) {
      const other = d + 2;
      if (((high % d) * 1000 + low) % d === 0 || ((high % other) * 1000 + low) % other === 0) {
        valid = 0;
      }
      d += 6;
    }
    if (valid === 1) {
      let field = 0;
      while (field < 3) {
        let value = n;
        let place = 1;
        if (field === 1) {
          value = high;
        }
        if (field === 2) {
          value = low;
          if (high > 0) {
            place = 100;
          }
        }
        while (place <= Math.trunc(value / 10)) {
          place *= 10;
        }
        while (place > 0) {
          console.log(48 + Math.trunc(value / place) % 10);
          place = Math.trunc(place / 10);
        }
        if (field === 0) {
          console.log(33);
          console.log(44 - delta);
          console.log(49);
          console.log(61);
          if (high === 0) {
            field++;
          }
        }
        field++;
      }
      console.log(${endrow});
      found++;
    }
    delta += 2;
  }
  n++;
}`;

// Represent a factorial by two base-1000 limbs. The larger limb may
// contain several digits. Split before multiplying to keep 14! in range.
export const factorialPrimes = {
  pageid: 14387,
  revision: 417295,
  expected: rows(
    '1!+1=2',
    '2!+1=3',
    '3!-1=5',
    '3!+1=7',
    '4!-1=23',
    '6!-1=719',
    '7!-1=5039',
    '11!+1=39916801',
    '12!-1=479001599',
    '14!-1=87178291199'
  ),
  js: factorialSearch,
  // Advance d² by 2*d*step + step². After 3! only 6k ± 1 can
  // divide either neighbour. Bias d² by 999 - tail so comparing the
  // high limbs suffices to test d² <= 1000 * head + tail.
  python: `upper = 0
lower = 1
count = 0
index = 1
while count < 10:
    lower = lower * index
    carry = lower // 1000
    upper = upper * index
    upper = upper + carry
    lower = lower % 1000
    change = 0 - 1
    while change <= 1:
        tail = lower + change
        head = upper
        if tail < 0:
            tail = tail + 1000
            head = head - 1
        if tail > 999:
            tail = tail - 1000
            head = head + 1
        valid = 1
        if head == 0:
            if tail < 2:
                valid = 0
        divisor = 5
        step = 2
        minor = 1024 - tail
        major = minor // 1000
        minor = minor % 1000
        while major <= head:
            rest = head % divisor
            rest = rest * 1000
            rest = rest + tail
            rest = rest % divisor
            gap = divisor * 2
            gap = gap + step
            gap = gap * step
            minor = minor + gap
            extra = minor // 1000
            major = major + extra
            minor = minor % 1000
            divisor = divisor + step
            step = 6 - step
            if rest == 0:
                valid = 0
                major = head + 1
        if valid == 1:
            if index > 9:
                digit = 49
                print(digit)
            digit = index % 10
            digit = digit + 48
            print(digit)
            digit = 33
            print(digit)
            sign = 44 - change
            print(sign)
            digit = 49
            print(digit)
            digit = 61
            print(digit)
            place = 100000000
            started = 0
            while place > 0:
                digit = head // place
                head = head % place
                if digit > 0:
                    started = 1
                if started == 1:
                    digit = digit + 48
                    print(digit)
                place = place // 10
            place = 100
            while place > 0:
                digit = tail // place
                tail = tail % place
                if digit > 0:
                    started = 1
                if started == 1:
                    digit = digit + 48
                    print(digit)
                place = place // 10
            digit = ${endrow}
            print(digit)
            count = count + 1
        change = change + 2
    index = index + 1`,
};
