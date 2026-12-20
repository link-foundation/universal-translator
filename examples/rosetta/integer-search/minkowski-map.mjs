// Separate the integer part and follow at most 16 left/right turns
// from the central node. Dyadic fractions stop at their first exact hit.
const inputs = [
  [1, 10946, 17711],
  [-1, 4, 9],
  [4, 3, 7],
  [0, 5, 8],
];
const expected = [
  5 / 3,
  (Math.sqrt(13) - 7) / 6,
  71 / 16,
  31 / 7,
  3 / 5,
  5 / 8,
].map((x) => Math.round(x * 10000));
const jsCases = inputs
  .map(
    ([whole, p, q], i) => `if (index === ${i}) {
    whole = ${whole < 0 ? '0 - 1' : whole};
    p = ${p};
    q = ${q};
  }`
  )
  .join('\n  ');
const pyCases = inputs
  .map(
    ([whole, p, q], i) => `if index == ${i}:
        whole = ${whole < 0 ? '0 - 1' : whole}
        p = ${p}
        q = ${q}`
  )
  .join('\n    ');

export const minkowskiMap = {
  pageid: 13244,
  revision: 417462,
  expected,
  js: `for (let index = 0; index < 4; index++) {
  let whole = 0;
  let p = 0;
  let q = 1;
  ${jsCases}
  let mode = index % 2;
  let passes = 1 + Math.trunc(index / 2);
  while (passes > 0) {
    let a = 0;
    let b = 1;
    let c = 1;
    let d = 1;
    let u = 1;
    let v = 2;
    let turns = 0;
    while (turns < 16) {
      const m = a + c;
      const n = b + d;
      let gap = p * n - q * m;
      if (mode === 1) {
        gap = p * v - q * u;
      }
      if (gap === 0) {
        turns = 16;
      }
      if (gap < 0) {
        c = m;
        d = n;
        u = 2 * u - 1;
        v *= 2;
      }
      if (gap > 0) {
        a = m;
        b = n;
        u = 2 * u + 1;
        v *= 2;
      }
      turns++;
    }
    p = u;
    q = v;
    if (mode === 1) {
      p = a + c;
      q = b + d;
    }
    const rounded = Math.trunc((p * 10000 + Math.trunc(q / 2)) / q);
    console.log(whole * 10000 + rounded);
    mode = 1 - mode;
    passes--;
  }
}`,
  python: `index = 0
while index < 4:
    p = 0
    q = 1
    whole = 0
    ${pyCases}
    mode = index % 2
    passes = 1
    if index > 1:
        passes = 2
    while passes > 0:
        path = 1
        depth = 0
        while depth < 16:
            twice = p * 2
            diff = twice - q
            if diff == 0:
                depth = 16
            if diff < 0:
                path = path * 2
                if mode == 0:
                    q = q - p
                if mode == 1:
                    p = twice
            if diff > 0:
                left = path * 2
                path = left + 1
                if mode == 0:
                    q = p
                p = diff
            depth = depth + 1
        p = 1
        q = 2
        while path > 1:
            turn = path % 2
            path = path // 2
            if mode == 0:
                step = turn * q
                p = p + step
                q = q * 2
            if mode == 1:
                if turn == 0:
                    q = q + p
                if turn == 1:
                    double = q * 2
                    previous = q
                    q = double - p
                    p = previous
        top = p * 10000
        half = q // 2
        shifted = top + half
        fraction = shifted // q
        base = whole * 10000
        result = base + fraction
        print(result)
        mode = 1 - mode
        passes = passes - 1
    index = index + 1`,
};
