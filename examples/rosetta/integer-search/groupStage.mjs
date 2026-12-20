// Recursively play all outcomes of each pairing. Rank tied rows
// consecutively: swapping teams on equal points preserves the histogram.
function standings() {
  const hist = Array(40).fill(0);
  const fixtures = [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [2, 3],
  ];
  function round(scores, i) {
    if (i === fixtures.length) {
      scores
        .sort((a, b) => b - a)
        .forEach((value, k) => hist[10 * k + value]++);
      return;
    }
    const [home, away] = fixtures[i];
    for (const [x, y] of [
      [3, 0],
      [1, 1],
      [0, 3],
    ]) {
      const next = scores.slice();
      next[home] += x;
      next[away] += y;
      round(next, i + 1);
    }
  }
  round([0, 0, 0, 0], 0);
  return hist;
}

export const groupStage = {
  pageid: 10220,
  revision: 420987,
  expected: standings(),
  js: `for (let place = 0; place < 4; place++) {
  let low = 0;
  let middle = 0;
  let high = 0;
  let nine = 0;
  for (let result = 0; result < 729; result++) {
    let code = result;
    let score = 0;
    for (let home = 1; home < 1000; home *= 10) {
      for (let away = home * 10; away <= 1000; away *= 10) {
        let outcome = code % 3;
        code = Math.trunc(code / 3);
        if (outcome === 0) { score += home * 3; }
        if (outcome === 1) { score += home + away; }
        if (outcome === 2) { score += away * 3; }
      }
    }
    let a = score % 10;
    let b = Math.trunc(score / 10) % 10;
    let c = Math.trunc(score / 100) % 10;
    let d = Math.trunc(score / 1000);
    let temp = 0;
    ${[
      ['a', 'b'],
      ['c', 'd'],
      ['a', 'c'],
      ['b', 'd'],
      ['b', 'c'],
    ]
      .map(
        ([x, y]) =>
          `if (${x} < ${y}) { temp = ${x}; ${x} = ${y}; ${y} = temp; }`
      )
      .join('\n    ')}
    let points = a;
    if (place === 1) { points = b; }
    if (place === 2) { points = c; }
    if (place === 3) { points = d; }
    let factor = 1;
    if (points % 3 === 1) { factor = 1000; }
    if (points % 3 === 2) { factor = 1000000; }
    let bucket = Math.trunc(points / 3);
    if (bucket === 0) { low += factor; }
    if (bucket === 1) { middle += factor; }
    if (bucket === 2) { high += factor; }
    if (bucket === 3) { nine++; }
  }
  for (let group = 0; group < 3; group++) {
    let bins = low;
    if (group === 1) { bins = middle; }
    if (group === 2) { bins = high; }
    for (let i = 0; i < 3; i++) {
      console.log(bins % 1000);
      bins = Math.trunc(bins / 1000);
    }
  }
  console.log(nine);
}`,
  python: `rank = 0
while rank < 4:
    low = 0
    middle = 0
    high = 0
    nine = 0
    game = 0
    while game < 729:
        left = 1
        value = game
        score = 0
        while left < 1000:
            right = left * 10
            while right <= 1000:
                digit = value % 3
                value = value // 3
                extra = left + right
                if digit == 0:
                    extra = left * 3
                if digit == 2:
                    extra = right * 3
                score = score + extra
                right = right * 10
            left = left * 10
        points = 0
        turn = 0
        while turn <= rank:
            points = 0
            scale = 1
            rest = score
            unit = 1
            while rest > 0:
                item = rest % 10
                rest = rest // 10
                if item > points:
                    points = item
                    scale = unit
                unit = unit * 10
            drop = points * scale
            score = score - drop
            turn = turn + 1
        block = points // 3
        shift = points % 3
        delta = 1
        while shift > 0:
            delta = delta * 1000
            shift = shift - 1
        if block == 0:
            low = low + delta
        if block == 1:
            middle = middle + delta
        if block == 2:
            high = high + delta
        if block == 3:
            nine = nine + 1
        game = game + 1
    index = 0
    while index < 3:
        bins = low
        if index == 1:
            bins = middle
        if index == 2:
            bins = high
        count = 0
        while count < 3:
            frequency = bins % 1000
            print(frequency)
            bins = bins // 1000
            count = count + 1
        index = index + 1
    print(nine)
    rank = rank + 1`,
};
