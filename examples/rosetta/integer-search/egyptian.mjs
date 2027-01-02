// Each row begins with the whole part. Encode each following denominator
// in seven base-10000 words (least significant first), with a zero
// denominator to end the row. Even the last term of 5/121 is exact.
function row(whole, ...terms) {
  return [
    whole,
    ...[...terms, 0n].flatMap((q) =>
      Array.from({ length: 7 }, (_, i) =>
        Number((q / 10000n ** BigInt(i)) % 10000n)
      )
    ),
  ];
}

export const egyptian = {
  pageid: 10075,
  revision: 417348,
  expected: [
    ...row(0, 2n, 3n, 16n),
    ...row(0, 25n, 757n, 763309n, 873960180913n, 1527612795642093418846225n),
    ...row(34, 8n, 95n, 14947n, 670223480n),
  ],
  stdoutFormat: 'decimal-lines',
  js: `let sample = 0;
while (sample < 3) {
  let a = 43;
  let b = 48;
  if (sample === 1) {
    a = 5;
    b = 121;
  }
  if (sample === 2) {
    a = 2014;
    b = 59;
  }
  console.log(Math.trunc(a / b));
  let n = a % b;
  let d = b;
  while (n > 0) {
    const q = Math.trunc((d - 1) / n) + 1;
    let word = q;
    let i = 0;
    while (i < 7) {
      console.log(word % 10000);
      word = Math.trunc(word / 10000);
      i = i + 1;
    }
    n = n * q - d;
    if (n === 1) {
      let carry = 0;
      i = 0;
      while (i < 7) {
        let first = d;
        let total = carry;
        let j = 0;
        while (j <= i) {
          let second = q;
          let k = i - j;
          while (k > 0) {
            second = Math.trunc(second / 10000);
            k = k - 1;
          }
          total = total + (first % 10000) * (second % 10000);
          first = Math.trunc(first / 10000);
          j = j + 1;
        }
        console.log(total % 10000);
        carry = Math.trunc(total / 10000);
        i = i + 1;
      }
      n = 0;
    }
    if (n > 1) {
      d = d * q;
    }
  }
  let count = 0;
  while (count < 7) {
    console.log(0);
    count = count + 1;
  }
  sample = sample + 1;
}`,
  // Divide d+n-1 by n, adding n-1 in the low word. Until the last
  // product the upper part of d fits in 17480. The top word of q is at
  // most 8739. Carry each column before accumulating the next one.
  python: `sample = 0
zero = 0
while sample < 3:
    a = 43
    low = 48
    if sample == 1:
        a = 5
        low = 121
    if sample == 2:
        a = 2014
        low = 59
    whole = a // low
    print(whole)
    n = a % low
    high = 0
    middle = 0
    while n > 0:
        top = high // n
        rest = high % n
        partial = rest * 10000
        partial = partial + middle
        center = partial // n
        rest = partial % n
        partial = rest * 10000
        partial = partial + low
        partial = partial + n
        partial = partial - 1
        bottom = partial // n
        rest = partial % n
        n = n - rest
        n = n - 1
        print(bottom)
        print(center)
        print(top)
        print(zero)
        print(zero)
        print(zero)
        print(zero)
        if n > 0:
            column = low * bottom
            first = column % 10000
            carry = column // 10000
            column = middle * bottom
            column = column + carry
            extra = low * center
            column = column + extra
            second = column % 10000
            carry = column // 10000
            column = high * bottom
            column = column + carry
            extra = middle * center
            column = column + extra
            extra = low * top
            column = column + extra
            if n == 1:
                print(first)
                print(second)
                digit = column % 10000
                print(digit)
                carry = column // 10000
                column = high * center
                column = column + carry
                extra = middle * top
                column = column + extra
                digit = column % 10000
                print(digit)
                carry = column // 10000
                column = high * top
                column = column + carry
                digit = column % 10000
                print(digit)
                carry = column // 10000
                digit = carry % 10000
                print(digit)
                digit = carry // 10000
                print(digit)
                n = 0
            low = first
            middle = second
            high = column
    count = 0
    while count < 7:
        print(zero)
        count = count + 1
    sample = sample + 1`,
};
