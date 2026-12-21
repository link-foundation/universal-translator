// Fixed-point rejection sampling. A decreasing run of at least k uniform
// draws below t has probability t^k/k! in the continuous limit. Even run
// lengths therefore accept with probability exp(-t). Split t > 1 into
// independent trials so every threshold fits into one 16-bit draw.
function sample() {
  let state = 12345n;
  const draw = () => {
    state = 18000n * (state & 65535n) + (state >> 16n);
    return Number(state & 65535n);
  };
  const accept = (limit) => {
    let count = 0;
    for (let next = draw(); next < limit; next = draw()) {
      count++;
      limit = next;
    }
    return count % 2 === 0;
  };
  const values = [];
  while (values.length < 1000) {
    const z = Math.floor((draw() / 65536 - 0.5) * 2560);
    const exponent = Math.floor(z ** 2 / 2);
    const whole = Math.floor(exponent / 65536);
    let trials = 0;
    while (trials < whole && accept(65536)) {
      trials++;
    }
    if (
      trials === whole &&
      (exponent % 65536 === 0 || accept(exponent % 65536))
    ) {
      values.push(512 + z);
    }
  }
  return values;
}

export const normalVariates = {
  pageid: 473,
  revision: 420050,
  expected: sample(),
  js: `let state = 12345;
let produced = 0;
while (produced < 1000) {
  state = 18000 * (state % 65536) + Math.trunc(state / 65536);
  const offset = Math.trunc((state % 65536) * 2560 / 65536) - 1280;
  let left = Math.trunc(offset * offset / 2);
  let accepted = 1;
  while (left > 0) {
    let threshold = left;
    if (threshold > 65536) {
      threshold = 65536;
    }
    left -= threshold;
    let active = 1;
    while (active === 1) {
      state = 18000 * (state % 65536) + Math.trunc(state / 65536);
      const draw = state % 65536;
      if (draw < threshold) {
        accepted = 1 - accepted;
        threshold = draw;
      } else {
        active = 0;
      }
    }
    if (accepted === 0) {
      left = 0;
    }
  }
  if (accepted === 1) {
    console.log(512 + offset);
    produced++;
  }
}`,
  python: `seed = 12345
needed = 1000
while needed > 0:
    low = seed % 65536
    high = seed // 65536
    product = low * 18000
    seed = high + product
    part = seed % 65536
    scaled = part * 2560
    shift = scaled // 65536
    centered = shift - 1280
    square = centered * centered
    amount = square // 2
    parity = 0
    while amount > 0:
        bound = 65536
        if amount < bound:
            bound = amount
        amount = amount - bound
        count = 0
        again = 1
        while again > 0:
            low = seed % 65536
            high = seed // 65536
            product = low * 18000
            seed = high + product
            value = seed % 65536
            again = 0
            if value < bound:
                count = count + 1
                again = 1
            bound = value
        parity = count % 2
        if parity == 1:
            amount = 0
    if parity == 0:
        result = shift - 768
        print(result)
        needed = needed - 1`,
};
