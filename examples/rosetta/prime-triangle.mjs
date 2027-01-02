// Rosetta Code, Prime triangle. Reserve both endpoints throughout the search.
function graph(size) {
  if (!Number.isInteger(size) || size < 2 || size > 20) {
    throw new RangeError('Prime triangle sizes are integers from 2 to 20');
  }
  const neighbors = new Uint32Array(size + 1);
  for (let a = 1; a < size; ++a) {
    for (let b = a + 1; b <= size; b += 2) {
      let divisor = 3;
      while (divisor * divisor <= a + b && (a + b) % divisor !== 0) {
        divisor += 2;
      }
      if (divisor * divisor > a + b) {
        neighbors[a] |= 1 << b;
        neighbors[b] |= 1 << a;
      }
    }
  }
  return { neighbors, interior: (1 << size) - 4 };
}

// Yield snapshots so callers can enumerate all rows without retaining millions.
export function* arrangements(size) {
  const { neighbors, interior } = graph(size);
  const path = [1];
  function* visit(last, remaining) {
    if (!remaining) {
      if (neighbors[last] & (1 << size)) {
        yield [...path, size];
      }
      return;
    }
    let choices = remaining & neighbors[last];
    while (choices) {
      const bit = choices & -choices;
      const next = 31 - Math.clz32(bit);
      path.push(next);
      yield* visit(next, remaining ^ bit);
      path.pop();
      choices ^= bit;
    }
  }
  yield* visit(1, interior);
}

export function countArrangements(size) {
  const { neighbors, interior } = graph(size);
  // A suffix depends only on its predecessor and the unused interior.
  // Bits zero and one are always clear. Store count + 1 to cache dead ends.
  const cache = new Uint32Array(size * (1 << (size - 2)));
  function count(last, remaining) {
    if (!remaining) {
      return (neighbors[last] >> size) & 1;
    }
    const index = (remaining >> 2) * size + last;
    if (cache[index]) {
      return cache[index] - 1;
    }
    let total = 0;
    let choices = neighbors[last] & remaining;
    while (choices) {
      const bit = choices & -choices;
      total += count(31 - Math.clz32(bit), remaining ^ bit);
      choices ^= bit;
    }
    cache[index] = total + 1;
    return total;
  }
  return count(1, interior);
}

if (import.meta.main) {
  const all = process.argv.includes('--all');
  for (let size = 2; size <= 20; size++) {
    for (const row of arrangements(size)) {
      console.log(row.join(' '));
      if (!all) {
        break;
      }
    }
  }
  for (let size = 2; size <= 20; size++) {
    console.log(size, countArrangements(size));
  }
}
