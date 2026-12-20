// Every forest is a multiset of smaller rooted trees. Store the
// children in order of decreasing size and wrap in an outer bag.
function forests(n, limit = n) {
  if (n === 0) {
    return [''];
  }
  const words = [];
  for (let size = 1; size <= Math.min(n, limit); size++) {
    for (const inside of forests(size - 1)) {
      for (const rest of forests(n - size, size)) {
        words.push(`1${inside}0${rest}`);
      }
    }
  }
  return words;
}
const expected = forests(4)
  .map((s) => Number(`1${s}0`))
  .sort((a, b) => a - b);

export const rootedBags = {
  pageid: 10615,
  revision: 417431,
  expected,
  js: `for (let code = 128; code < 256; code += 2) {
  let bits = code;
  let height = 0;
  let valid = 1;
  let word = 1;
  for (let cursor = 0; cursor < 8; cursor++) {
    const digit = Math.trunc(bits / 128);
    bits = 2 * (bits % 128);
    word = 10 * word + digit;
    height += 2 * digit - 1;
    if (height < 0) {
      valid = 0;
    }
  }
  if (height !== 0) {
    valid = 0;
  }
  if (valid === 1) {
    let stream = code;
    for (let start = 0; start < 8; start++) {
      if (stream > 127) {
        let rest = stream;
        let previous = 9;
        while (rest > 127) {
          let depth = 1;
          let span = 1;
          rest = 2 * (rest % 128);
          while (depth > 0) {
            depth += 2 * Math.trunc(rest / 128) - 1;
            rest = 2 * (rest % 128);
            span++;
          }
          if (span > previous) {
            valid = 0;
          }
          previous = span;
        }
      }
      stream = 2 * (stream % 128);
    }
    if (valid === 1) {
      console.log(word * 10);
    }
  }
}`,
  python: `mask = 128
while mask < 256:
    order = 9
    starts = 0
    depth = 0
    word = 1
    valid = 1
    place = 128
    index = 0
    while place > 0:
        part = mask // place
        bit = part % 2
        shifted = word * 10
        word = shifted + bit
        if bit == 1:
            parents = order * 10
            order = parents + 9
            saved = starts * 10
            starts = saved + index
            depth = depth + 1
        if bit == 0:
            if depth == 0:
                valid = 0
            if depth > 0:
                depth = depth - 1
                begin = starts % 10
                starts = starts // 10
                width = index - begin
                order = order // 10
                limit = order % 10
                if width > limit:
                    valid = 0
                older = order - limit
                order = older + width
        index = index + 1
        place = place // 2
    if depth == 0:
        if valid == 1:
            tree = word * 10
            print(tree)
    mask = mask + 2`,
};
