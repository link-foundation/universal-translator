// Choose 2, 3, 4, 6 and 12. The remaining truth values follow in
// dependency order. A solution must reproduce all five chosen bits.
export const twelve = {
  pageid: 8953,
  revision: 419379,
  expected: [1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 0],
  js: `for (let guess = 0; guess < 32; guess++) {
  const a = 1;
  const b = guess % 2;
  const c = Math.trunc(guess / 2) % 2;
  const d = Math.trunc(guess / 4) % 2;
  const f = Math.trunc(guess / 8) % 2;
  const l = Math.trunc(guess / 16);
  const e = (1 - b) * (1 - c) * (1 - d);
  const g = (b + c) % 2;
  const h = 1 - g + g * e * f;
  let i = 0;
  if (a + b + c + d + e + f === 3) {
    i = 1;
  }
  let k = 0;
  if (g + h + i === 1) {
    k = 1;
  }
  const j = k * l;
  let result = 4 * (1 - e + e * f * g);
  if (g + h + i + j + k + l === 3) {
    result++;
  }
  if (b + d + f + h + j + l === 2) {
    result += 2;
  }
  if (a + c + e + g + i + k === 4) {
    result += 8;
  }
  if (a + b + c + d + e + f + g + h + i + j + k === 4) {
    result += 16;
  }
  if (result === guess) {
${[...'abcdefghijkl'].map((name) => `    console.log(${name});`).join('\n')}
  }
}`,
  // Choose 5 in place of 4 and apply the implication in statement 4.
  python: `mask = 0
while mask < 32:
    a = 1
    b = mask % 2
    bits = mask // 2
    c = bits % 2
    bits = bits // 2
    e = bits % 2
    bits = bits // 2
    f = bits % 2
    l = bits // 2
    g = 0
    if b != c:
        g = 1
    d = 1
    if e == 1:
        d = f * g
    h = 1
    if g == 1:
        h = e * f
    three = b + c
    three = three + d
    first = three + 1
    first = first + e
    first = first + f
    i = 0
    if first == 3:
        i = 1
    trio = g + h
    trio = trio + i
    k = 0
    if trio == 1:
        k = 1
    j = k * l
    last = trio + j
    last = last + k
    total = first + last
    last = last + l
    even = b + d
    even = even + f
    even = even + h
    even = even + j
    even = even + l
    odd = first + last
    odd = odd - even
    valid = 0
    if last == 3:
        valid = valid + 1
    if even == 2:
        valid = valid + 2
    if three == 0:
        valid = valid + 4
    if odd == 4:
        valid = valid + 8
    if total == 4:
        valid = valid + 16
    if valid == mask:
${[...'abcdefghijkl'].map((name) => `        print(${name})`).join('\n')}
    mask = mask + 1`,
};
