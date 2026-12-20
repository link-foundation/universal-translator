// Repeated digit addition preserves a positive multiple's checksum.
export function checksum(value, base = 10) {
  while (value >= base) {
    value = [...value.toString(base)].reduce(
      (sum, digit) => sum + Number.parseInt(digit, base),
      0
    );
  }
  return value;
}

function isKaprekar(n, base) {
  if (n === 1) {
    return true;
  }
  const digits = (n ** 2).toString(base);
  for (let split = 1; split < digits.length; split++) {
    const suffix = Number.parseInt(digits.slice(split), base);
    if (
      suffix &&
      Number.parseInt(digits.slice(0, split), base) + suffix === n
    ) {
      return true;
    }
  }
  return false;
}

function observations(base) {
  const values = [];
  for (let n = 1; n <= 100; n++) {
    const check = checksum(n, base);
    const kaprekar = isKaprekar(n, base);
    if (check === checksum(n * n, base)) {
      values.push(n, check, Number(kaprekar));
    } else if (kaprekar) {
      throw new Error(`Filter lost ${n} in base ${base}`);
    }
  }
  return [base, ...values, values.length / 3];
}

export const castingOut = {
  pageid: 8787,
  revision: 419300,
  expected: [
    checksum(318682),
    checksum(101558217124),
    ...observations(10),
    ...observations(16),
  ],
  js: `let example = 318682;
for (let row = 0; row < 2; row++) {
  let total = example;
  while (total > 9) {
    let digits = total;
    total = 0;
    while (digits > 0) {
      total += digits % 10;
      digits = Math.trunc(digits / 10);
    }
  }
  console.log(total);
  const lower = 318682 % 1000;
  const upper = Math.trunc(318682 / 1000);
  const low = lower * lower;
  const middle = 2 * upper * lower + Math.trunc(low / 1000);
  const high = upper * upper + Math.trunc(middle / 1000);
  example = high + middle % 1000 + low % 1000;
}
let base = 10;
while (base <= 16) {
  console.log(base);
  const modulus = base - 1;
  let count = 0;
  for (let n = 1; n <= 100; n++) {
    const square = n * n;
    if (n % modulus === square % modulus) {
      console.log(n);
      let digit = n % modulus;
      if (digit === 0) digit = modulus;
      console.log(digit);
      let found = 0;
      let place = base;
      while (place <= square * base) {
        const right = square % place;
        if (right > 0 && Math.trunc(square / place) + right === n) found = 1;
        place = place * base;
      }
      console.log(found);
      count++;
    }
  }
  console.log(count);
  base += 6;
}`,
  python: `example = 318682
row = 0
while row < 2:
    current = example
    if row == 1:
        current = 101558
        remaining = 217124
        while remaining > 0:
            digit = remaining % 10
            current = current + digit
            remaining = remaining // 10
    while current > 9:
        total = 0
        while current > 0:
            digit = current % 10
            total = total + digit
            current = current // 10
        current = total
    print(current)
    row = row + 1
radix = 10
while radix <= 16:
    print(radix)
    modulus = radix - 1
    count = 0
    value = 1
    while value <= 100:
        previous = value - 1
        product = value * previous
        residual = product % modulus
        if residual == 0:
            print(value)
            reduced = previous % modulus
            check = reduced + 1
            print(check)
            count = count + 1
            square = value * value
            high = square
            place = 1
            valid = 0
            while high > 0:
                high = high // radix
                place = place * radix
                left = place * high
                low = square - left
                if low > 0:
                    combined = low + high
                    if combined == value:
                        valid = 1
            print(valid)
        value = value + 1
    print(count)
    radix = radix + 6`,
};
