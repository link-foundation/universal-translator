// Take one pivot out before packing. At most nine decimal digits remain.
// Keep the lengths separately so a zero at either end survives selection.
const values = [9, 8, 7, 6, 5, 0, 1, 2, 3, 4];

export const quickselect = {
  pageid: 9736,
  revision: 411875,
  expected: [...values].sort((a, b) => b - a),
  // Select in descending order, using the first value as the initial pivot.
  js: `for (let rank = 0; rank < ${values.length}; rank++) {
  let pivot = ${values[0]};
  let rest = ${values.slice(1).reverse().join('')};
  let size = ${values.length - 1};
  let wanted = rank;
  let found = 0;
  while (found === 0) {
    let high = 0;
    let low = 0;
    let larger = 0;
    let smaller = 0;
    for (let i = 0; i < size; i++) {
      let item = rest % 10;
      rest = Math.trunc(rest / 10);
      if (item > pivot) {
        high = high * 10 + item;
        larger++;
      }
      if (item < pivot) {
        low = low * 10 + item;
        smaller++;
      }
    }
    if (wanted < larger) {
      pivot = high % 10;
      rest = Math.trunc(high / 10);
      size = larger - 1;
    } else if (wanted > size - smaller) {
      wanted -= size - smaller + 1;
      pivot = low % 10;
      rest = Math.trunc(low / 10);
      size = smaller - 1;
    } else {
      console.log(pivot);
      found = 1;
    }
  }
}`,
  // Select by ascending rank from the last pivot. Keep a single buffer,
  // partitioning smaller and larger elements at opposite ends.
  python: `rank = ${values.length}
while rank > 0:
    goal = rank
    pivot = ${values.at(-1)}
    rest = ${values.slice(0, -1).join('')}
    size = ${values.length - 1}
    seeking = 1
    while seeking == 1:
        left = 1
        right = 1
        step = 0
        while step < size:
            right = right * 10
            step = step + 1
        below = 0
        above = 0
        buffer = 0
        index = 0
        while index < size:
            value = rest % 10
            rest = rest // 10
            if value < pivot:
                term = value * left
                buffer = buffer + term
                left = left * 10
                below = below + 1
            if value > pivot:
                right = right // 10
                term = value * right
                buffer = buffer + term
                above = above + 1
            index = index + 1
        bound = size - above
        bound = bound + 1
        if goal > below:
            if goal <= bound:
                print(pivot)
                seeking = 0
        if goal <= below:
            rest = buffer % left
            pivot = rest % 10
            rest = rest // 10
            size = below - 1
        if goal > bound:
            goal = goal - bound
            rest = buffer // right
            pivot = rest % 10
            rest = rest // 10
            size = above - 1
    rank = rank - 1`,
};
