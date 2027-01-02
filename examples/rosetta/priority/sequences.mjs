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

// Generate both complementary sequences without a fixed table. observe(1000)
// checks every multiplicity, so matching only the sums would be insufficient.
export const figure = {
  pageid: 7959,
  revision: 419333,
  name: 'observe',
  inputs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1000].map((n) => [n]),
  expected: [1, 3, 7, 12, 18, 26, 35, 45, 56, 69, 1000],
  javascript: `function figure(n, which) {
  const values = new Array(n + 1).fill(0);
  values[1] = 1;
  let next = 2;
  let pos = 2;
  for (let i = 2; i <= n; i++) {
    values[i] = values[i - 1] + next;
    next++;
    if (values[pos] === next) {
      next++;
      pos++;
    }
  }
  if (which === 1) {
    return values[n];
  }
  return next;
}

function ffr(n) {
  return figure(n, 1);
}

function ffs(n) {
  return figure(n, 2);
}

function observe(n) {
  if (n <= 10) {
    return ffr(n);
  }
  const counts = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    let value = 0;
    if (i <= 40) {
      value = ffr(i);
    } else {
      value = ffs(i - 40);
    }
    counts[value] = counts[value] + 1;
  }
  let unique = 0;
  for (let i = 1; i <= n; i++) {
    if (counts[i] === 1) {
      unique++;
    }
  }
  return unique;
}`,
  python: `def ffr(n):
    terms = [1] * n
    gap = 2
    skip = 1
    for i in range(1, n):
        terms[i] = terms[i - 1] + gap
        gap += 1
        if gap == terms[skip]:
            skip += 1
            gap += 1
    return terms[n - 1]

def ffs(n):
    return ffr(n + 1) - ffr(n)

def observe(size):
    if size < 11:
        return ffr(size)
    occurrences = [0] * (size + 1)
    for i in range(1, 41):
        index = ffr(i)
        occurrences[index] += 1
    for j in range(1, size - 39):
        rank = ffs(j)
        occurrences[rank] += 1
    for k in range(1, size + 1):
        if occurrences[k] != 1:
            return 0
    return size`,
  go: `func ffr(n int) int {
    terms := make([]int, n + 1)
    terms[1] = 1
    used := 1
    for i := 1; i < n; i++ {
        terms[i + 1] = terms[i] + i + used
        if i + used + 1 == terms[used + 1] {
            used++
        }
    }
    return terms[n]
}

func ffs(n int) int {
    return ffr(n + 1) - ffr(n)
}

func observe(size int) int {
    if size <= 10 {
        return ffr(size)
    }
    seen := make([]int, size + 1)
    for i := 1; i <= 40; i++ {
        slot := ffr(i)
        seen[slot] = seen[slot] + 1
    }
    for j := 1; j <= size - 40; j++ {
        index := ffs(j)
        seen[index] = seen[index] + 1
    }
    missing := 0
    for k := 1; k <= size; k++ {
        if seen[k] != 1 {
            missing++
        }
    }
    return size - missing
}`,
  rust: `fn figure(n: i64, complement: i64) -> i64 {
    let mut r = vec![1; n as usize];
    let mut s = 2;
    let mut skipped = 1;
    let mut i = 1;
    while i < n {
        r[i as usize] = s + r[(i - 1) as usize];
        s += 1;
        if s == r[skipped as usize] {
            skipped += 1;
            s += 1;
        }
        i += 1;
    }
    if complement > 0 {
        return s;
    }
    return r[(n - 1) as usize];
}

fn ffr(n: i64) -> i64 {
    return figure(n, 0);
}

fn ffs(n: i64) -> i64 {
    return figure(n, 1);
}

fn observe(limit: i64) -> i64 {
    if limit <= 10 {
        return ffr(limit);
    }
    let mut counts = vec![0; (limit + 1) as usize];
    let mut i = 1;
    while i <= limit - 40 {
        let value = ffs(i);
        counts[value as usize] += 1;
        if i <= 40 {
            let other = ffr(i);
            counts[other as usize] += 1;
        }
        i += 1;
    }
    let mut total = 0;
    for k in 1..=limit {
        if counts[k as usize] == 1 {
            total += 1;
        }
    }
    return total;
}`,
};

// Positive requests select a term, negative requests find the first index
// of that value's magnitude. Zero counts coprime pairs through term 1000.
export const stern = {
  pageid: 10451,
  revision: 417650,
  name: 'stern',
  inputs: [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, -1, -2, -3, -4, -5, -6,
    -7, -8, -9, -10, -100, 0,
  ].map((n) => [n]),
  expected: [
    1, 1, 2, 1, 3, 2, 3, 1, 4, 3, 5, 2, 5, 3, 4, 1, 3, 5, 9, 11, 33, 19, 21, 35,
    39, 1179, 999,
  ],
  // For consecutive terms a,b, the next term is b*(2*floor(a/b)+1)-a.
  // Keep the pair, including during the Euclidean checks at index 1..999.
  javascript: `function stern(query) {
  let left = 1;
  let right = 1;
  let pairs = 0;
  for (let i = 1; i <= 2048; i++) {
    if (query === i) return left;
    if (left + query === 0) return i;
    if (query === 0) {
      if (i === 1000) return pairs;
      let a = left;
      let b = right;
      while (b > 0) {
        const rest = a % b;
        a = b;
        b = rest;
      }
      if (a === 1) pairs++;
    }
    const next = (2 * Math.trunc(left / right) + 1) * right - left;
    left = right;
    right = next;
  }
  return 0;
}`,
  python: `def stern(request):
    numerator = 1
    denominator = 1
    count = 0
    end = 2048
    if request == 0:
        end = 999
    for position in range(1, end + 1):
        if position == request:
            return numerator
        if numerator + request == 0:
            return position
        if request == 0:
            x = numerator
            y = denominator
            while x > 0:
                remainder = y % x
                y = x
                x = remainder
            if y == 1:
                count += 1
        offset = numerator % denominator
        following = numerator + denominator - 2 * offset
        numerator = denominator
        denominator = following
    return count`,
  go: `func stern(target int) int {
    terms := make([]int, 2049)
    terms[1] = 1
    terms[2] = 1
    for n := 2; n <= 1024; n++ {
        terms[2 * n - 1] = terms[n] + terms[n - 1]
        terms[2 * n] = terms[n]
    }
    if target > 0 {
        return terms[target]
    }
    if target < 0 {
        for p := 1; p < len(terms); p++ {
            if terms[p] == 0 - target {
                return p
            }
        }
        return 0
    }
    count := 0
    for k := 2; k <= 1000; k++ {
        x := terms[k]
        y := terms[k - 1]
        for x != y {
            if x > y {
                x -= y
            } else {
                y -= x
            }
        }
        if x == 1 {
            count++
        }
    }
    return count
}`,
  rust: `fn stern(request: i64) -> i64 {
    let mut list = vec![1, 1];
    let mut i = 1;
    while i < 1024 {
        let term = list[i as usize];
        let sum = term + list[(i - 1) as usize];
        list.push(sum);
        list.push(term);
        i += 1;
    }
    if request > 0 {
        return list[(request - 1) as usize];
    }
    if request < 0 {
        let mut position = 0;
        while position < list.len() as i64 {
            if list[position as usize] + request == 0 {
                return position + 1;
            }
            position += 1;
        }
        return 0;
    }
    let mut failures = 0;
    for k in 1..1000 {
        let mut x = list[k as usize];
        let mut y = list[(k - 1) as usize];
        while y != 0 {
            let r = x % y;
            x = y;
            y = r;
        }
        if x != 1 {
            failures += 1;
        }
    }
    return 999 - failures;
}`,
};
