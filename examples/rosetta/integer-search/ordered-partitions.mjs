// Use a decimal digit for each block size (first block at units)
// with a high sentinel of 1. Each result labels the elements in order.
export const orderedPartitions = {
  pageid: 6670,
  revision: 418345,
  expected: [1133, 1313, 1331, 3113, 3131, 3311],
  js: `function partitions(sizes, previous) {
  let rest = sizes;
  let blocks = 0;
  let sentinel = 1;
  let items = 0;
  while (rest > 1) {
    items += rest % 10;
    blocks++;
    sentinel *= 10;
    rest = Math.trunc(rest / 10);
  }
  let limit = 1;
  let start = 0;
  let prior = previous;
  for (let index = 0; index < items; index++) {
    if (previous > 0) {
      start += (prior % 10 - 1) * limit;
      prior = Math.trunc(prior / 10);
    }
    limit *= blocks;
  }
  if (previous > 0) {
    start++;
  }
  let answer = 0;
  while (start < limit) {
    let candidate = start;
    let counts = 0;
    let labels = 0;
    let place = 1;
    for (let item = 0; item < items; item++) {
      const block = candidate % blocks;
      candidate = Math.trunc(candidate / blocks);
      labels += (block + 1) * place;
      place *= 10;
      let weight = 1;
      for (let digit = 0; digit < block; digit++) {
        weight *= 10;
      }
      counts += weight;
    }
    start++;
    if (counts + sentinel === sizes) {
      answer = labels;
      start = limit;
    }
  }
  return answer;
}
let last = 0;
let running = 1;
while (running > 0) {
  last = partitions(1202, last);
  if (last > 0) {
    console.log(last);
  }
  if (last === 0) {
    running = 0;
  }
}`,
  // Choose the two members of the first block in lexical order.
  // Empty middle block leaves every other element in the third.
  python: `first = 1
while first < 4:
    second = first + 1
    while second <= 4:
        labels = 0
        item = 1
        while item <= 4:
            block = 3
            if item == first:
                block = 1
            if item == second:
                block = 1
            labels = labels * 10
            labels = labels + block
            item = item + 1
        print(labels)
        second = second + 1
    first = first + 1`,
};
