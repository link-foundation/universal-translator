// Emit each block p n p by its integer prefix p, with n fixed for
// the group. Inserting n between copies of p covers all n rotations.
function reference() {
  const result = [];
  for (let n = 1; n <= 7; n++) {
    const symbols = Array.from({ length: n - 1 }, (_, i) => i + 1);
    const blocks = [];
    let total = 1;
    for (let k = 1; k < n; k++) {
      total *= k;
    }
    for (let i = 0; i < total; i++) {
      // Reverse the nested suffix rotations to read the i-th block.
      const block = [...symbols];
      let cycle = total;
      for (let width = n - 1; width > 1; width--) {
        cycle /= width;
        const offset = Math.floor(i / cycle) % width;
        const part = block.splice(n - 1 - width);
        block.push(
          ...part.slice(width - offset),
          ...part.slice(0, width - offset)
        );
      }
      blocks.push(Number(block.join('')));
    }
    result.push(n, total * n * n, total * (2 * n - 1), ...blocks);
  }
  return result;
}
export const rotationBlocks = {
  pageid: 10413,
  revision: 417669,
  expected: reference(),
  js: `for (let n = 1; n <= 7; n++) {
  let total = 1;
  let prefix = 0;
  for (let k = 1; k < n; k++) {
    total *= k;
    prefix = prefix * 10 + k;
  }
  console.log(n);
  console.log(total * n * n);
  console.log(total * (2 * n - 1));
  for (let step = 1; step <= total; step++) {
    console.log(prefix);
    let width = 2;
    let scale = 10;
    let cycle = 1;
    while (width < n) {
      if (step % cycle === 0) {
        let suffix = prefix % (scale * 10);
        let last = suffix % 10;
        prefix = prefix - suffix + last * scale + Math.trunc(suffix / 10);
      }
      cycle *= width;
      scale *= 10;
      width++;
    }
  }
}`,
  python: `n = 1
while n <= 7:
    total = 1
    seed = 0
    k = 1
    while k < n:
        total = total * k
        digits = seed * 10
        seed = digits + k
        k = k + 1
    print(n)
    count = total * n
    baseline = count * n
    print(baseline)
    twice = count * 2
    length = twice - total
    print(length)
    index = 0
    while index < total:
        value = seed
        rank = index
        size = n - 1
        period = total
        limit = 1
        j = 1
        while j < size:
            limit = limit * 10
            j = j + 1
        while size > 1:
            period = period // size
            turns = rank // period
            rank = rank % period
            power = limit * 10
            lower = value % power
            head = value - lower
            while turns > 0:
                unit = lower % 10
                shift = unit * limit
                body = lower // 10
                lower = shift + body
                turns = turns - 1
            value = head + lower
            limit = limit // 10
            size = size - 1
        print(value)
        index = index + 1
    n = n + 1`,
};
