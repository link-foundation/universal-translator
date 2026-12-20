// The shorter example is the first four rows of the full triangle.
const triangle = [
  [55],
  [94, 48],
  [95, 30, 96],
  [77, 71, 26, 67],
  [97, 13, 76, 38, 45],
  [7, 36, 79, 16, 37, 68],
  [48, 7, 9, 18, 70, 26, 6],
  [18, 72, 79, 46, 59, 79, 29, 90],
  [20, 76, 87, 11, 32, 7, 7, 49, 18],
  [27, 83, 58, 35, 71, 11, 25, 57, 29, 85],
  [14, 64, 36, 96, 27, 11, 58, 56, 92, 18, 55],
  [2, 90, 3, 60, 48, 49, 41, 46, 33, 36, 47, 23],
  [92, 50, 48, 2, 36, 59, 42, 79, 72, 20, 82, 77, 42],
  [56, 78, 38, 80, 39, 75, 2, 71, 66, 66, 1, 3, 55, 72],
  [44, 25, 67, 84, 71, 67, 11, 61, 40, 57, 58, 89, 40, 56, 36],
  [85, 32, 25, 85, 57, 48, 84, 35, 47, 62, 17, 1, 1, 99, 89, 52],
  [6, 71, 28, 75, 94, 48, 37, 10, 23, 51, 6, 48, 53, 18, 74, 98, 15],
  [27, 2, 92, 23, 8, 71, 76, 84, 15, 52, 92, 63, 81, 10, 44, 10, 69, 93],
];

export const path = {
  pageid: 9920,
  revision: 420381,
  name: 'path',
  inputs: [
    [triangle.slice(0, 4).flat(), 4],
    [triangle.flat(), 18],
    [[4, 9, 8, 1, 0, 6], 3],
  ],
  expected: [321, 1320, 18],
  javascript: `function path(cells, depth) {
  let end = cells.length - depth;
  for (let width = depth - 1; width > 0; width--) {
    for (let column = 0; column < width; column++) {
      const index = end - 1 - column;
      let child = index + width;
      if (cells[child + 1] > cells[child]) {
        child++;
      }
      cells[index] = cells[index] + cells[child];
    }
    end -= width;
  }
  return cells[0];
}`,
  python: `def path(values, height):
    offset = len(values)
    width = height
    while width > 1:
        offset -= width
        for column in range(width - 1):
            best = values[offset + column]
            if values[offset + column + 1] > best:
                best = values[offset + column + 1]
            parent = offset - width + 1 + column
            values[parent] = values[parent] + best
        width -= 1
    return values[0]`,
  go: `func path(data []int, rows int) int {
    start := len(data) - rows
    for width := rows - 1; width > 0; width-- {
        start -= width
        for i := 0; i < width; i++ {
            left := start + width + i
            score := data[left + 1]
            if data[left] > score {
                score = data[left]
            }
            data[start + i] = data[start + i] + score
        }
    }
    return data[0]
}`,
  rust: `fn path(mut values: Vec<i64>, depth: i64) -> i64 {
    let mut row = depth;
    let mut end = values.len() as i64;
    while row > 1 {
        end -= row;
        row -= 1;
        let mut i = end - row;
        while i < end {
            let child = i + row;
            let mut weight = values[child as usize];
            if values[(child + 1) as usize] > weight {
                weight = values[(child + 1) as usize];
            }
            values[i as usize] = values[i as usize] + weight;
            i += 1;
        }
    }
    return values[0];
}`,
};

// A single function answers both requested observations. A negative flag
// requests the decline count; every array has a spare entry for index zero.
export const q = {
  pageid: 7961,
  revision: 419609,
  name: 'hofstadter',
  inputs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1000, 100000].map((n) => [
    n,
    n === 100000 ? -1 : 1,
  ]),
  expected: [1, 1, 2, 3, 3, 4, 5, 5, 6, 6, 502, 49798],
  javascript: `function hofstadter(n, mode) {
  const values = new Array(n + 2).fill(1);
  let count = 0;
  for (let i = 3; i <= n; i++) {
    const previous = values[i - 1];
    values[i] = values[i - previous] + values[i - values[i - 2]];
    if (values[i] < previous) {
      count++;
    }
  }
  if (mode < 0) {
    return count;
  }
  return values[n];
}`,
  python: `def hofstadter(limit, mode):
    terms = [1] * (limit + 2)
    smaller = 0
    i = 3
    while i <= limit:
        first = i - terms[i - 1]
        second = i - terms[i - 2]
        terms[i] = terms[first] + terms[second]
        if terms[i - 1] > terms[i]:
            smaller += 1
        i += 1
    if mode > 0:
        return terms[limit]
    return smaller`,
  go: `func hofstadter(index int, mode int) int {
    terms := make([]int, index + 2)
    terms[1] = 1
    terms[2] = 1
    drops := 0
    for i := 3; i <= index; i++ {
        a := terms[i - 1]
        b := terms[i - 2]
        terms[i] = terms[i - a] + terms[i - b]
        if terms[i] < a {
            drops++
        }
    }
    if mode < 0 {
        return drops
    }
    return terms[index]
}`,
  rust: `fn hofstadter(n: i64, flag: i64) -> i64 {
    let mut terms = vec![1; (n + 2) as usize];
    let mut declines = 0;
    let mut position = 3;
    while position <= n {
        let last = terms[(position - 1) as usize];
        let before = terms[(position - 2) as usize];
        let term = terms[(position - last) as usize] + terms[(position - before) as usize];
        if term < last {
            declines += 1;
        }
        terms[position as usize] = term;
        position += 1;
    }
    if flag > 0 {
        return terms[n as usize];
    }
    return declines;
}`,
};
