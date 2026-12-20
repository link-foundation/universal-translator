// Four groups: exact permutations, exact combinations, followed by
// the same operators in a decimal float with four significant digits.
function samples() {
  const rows = [];
  for (const [kind, first, step, last] of [
    [0, 1, 1, 12],
    [1, 10, 10, 60],
    [2, 5, 2999, 15000],
    [3, 100, 100, 1000],
  ]) {
    for (let n = first; n <= last; n += step) {
      let value = 1n;
      let exponent = 0;
      const k = Math.min(n, 4);
      for (let j = 1; j <= k; j++) {
        value *= BigInt(n - j + 1);
        if (kind % 2 === 1) {
          value /= BigInt(j);
        }
        if (kind >= 2) {
          const cut = Math.max(0, String(value).length - 4);
          value /= 10n ** BigInt(cut);
          exponent += cut;
        }
      }
      rows.push(kind, n, k, Number(value), exponent);
    }
  }
  return rows;
}

export const decimalCounting = {
  pageid: 9448,
  revision: 419149,
  expected: samples(),
  js: `for (let kind = 0; kind < 4; kind++) {
  let n = 1;
  let step = 1;
  let limit = 12;
  if (kind === 1) { n = 10; step = 10; limit = 60; }
  if (kind === 2) { n = 5; step = 2999; limit = 15000; }
  if (kind === 3) { n = 100; step = 100; limit = 1000; }
  while (n <= limit) {
    let k = 4;
    if (n < k) { k = n; }
    let value = 1;
    let exponent = 0;
    for (let j = 1; j <= k; j++) {
      value = value * (n - j + 1);
      if (kind % 2 === 1) { value = Math.trunc(value / j); }
      if (kind > 1) {
        while (value > 9999) {
          exponent++;
          value = Math.trunc(value / 10);
        }
      }
    }
    console.log(kind);
    console.log(n);
    console.log(k);
    console.log(value);
    console.log(exponent);
    n += step;
  }
}`,
  python: `index = 1
while index <= 34:
    mode = 0
    size = index
    if index > 12:
        mode = 1
        group = index - 12
        size = group * 10
    if index > 18:
        mode = 2
        offset = index - 19
        product = offset * 2999
        size = product + 5
    if index > 24:
        mode = 3
        base = index - 24
        size = base * 100
    choose = mode % 2
    terms = 4
    if size < 4:
        terms = size
    exp = 0
    answer = 1
    factor = size
    stop = size - terms
    while factor > stop:
        part = answer * factor
        used = size - factor
        divisor = used + 1
        if choose == 1:
            part = part // divisor
        scale = 1
        if mode > 1:
            check = part // 10000
            while check > 0:
                scale = scale * 10
                check = check // 10
                exp = exp + 1
        answer = part // scale
        factor = factor - 1
    print(mode)
    print(size)
    print(terms)
    print(answer)
    print(exp)
    index = index + 1`,
};
