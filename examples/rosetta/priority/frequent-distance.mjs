// Share a dense alphabet across both inputs. Encoding preserves code point
// identity and order, leaving all counting and tie breaking to the programs.
export const pairs = [
  ['night', 'nacht', 2, 10],
  ['my', 'a', 2, 10],
  ['research', 'research', 2, 10],
  ['significant', 'capabilities', 2, 10],
  [
    'LCLYTHIGRNIYYGSYLYSETWNTGIMLLLITMATAFMGYVLPWGQMSFWGATVITNLFSAIPYIGTNLV',
    'EWIWGGFSVDKATLNRFFAFHFILPFTMVALAGVHLTFLHETGSNNPLGLTSDSDKIPFHPYYTIKDFLG',
    2,
    100,
  ],
  ['aabb', 'bbaa', 1, 4],
  ['🦉é🦉', 'é🦉é', 2, 0],
  ['hello', 'hello', 0, 9],
  ['ab', 'ba', 5, 7],
  ['', 'x', 2, 3],
];

function encode([left, right, k, n]) {
  const alphabet = new Map();
  function index(letter) {
    if (!alphabet.has(letter)) {
      alphabet.set(letter, alphabet.size);
    }
    return alphabet.get(letter);
  }
  return [
    Array.from(left, index),
    Array.from(right, index),
    k,
    n,
    alphabet.size,
  ];
}

// For fixed k, each implementation makes a bounded number of linear
// passes. A strict improvement leaves the first occurrence ahead on ties.
export const frequentDistance = {
  pageid: 10052,
  revision: 420856,
  name: 'distance',
  inputs: pairs.map(encode),
  expected: [8, 10, 2, 4, 83, 4, -6, 9, 3, 3],
  javascript: `function distance(left, right, k, n, width) {
  const a = new Array(width).fill(0);
  const b = new Array(width).fill(0);
  for (let i = 0; i < left.length; i++) {
    a[left[i]]++;
  }
  for (let j = 0; j < right.length; j++) {
    b[right[j]]++;
  }
  for (let rank = 0; rank < k; rank++) {
    let best = 0;
    let winner = 0;
    for (let p = 0; p < left.length; p++) {
      const symbol = left[p];
      if (a[symbol] > best) {
        best = a[symbol];
        winner = symbol;
      }
    }
    if (best > 0) {
      a[winner] = 0 - best;
    }
    let high = 0;
    let top = 0;
    for (let q = 0; q < right.length; q++) {
      const letter = right[q];
      if (b[letter] > high) {
        high = b[letter];
        top = letter;
      }
    }
    if (high > 0) {
      b[top] = 0 - high;
    }
  }
  let result = n;
  for (let c = 0; c < width; c++) {
    if (a[c] < 0 && b[c] < 0) {
      result += a[c] + b[c];
    }
  }
  return result;
}`,
  python: `def distance(first, second, count, limit, size):
    weights = [0] * size
    for i in range(len(first)):
        key = first[i]
        weights[key] += 1
    for rank in range(count):
        maximum = 0
        selected = 0
        for j in range(len(first)):
            candidate = first[j]
            if weights[candidate] > maximum:
                maximum = weights[candidate]
                selected = candidate
        if maximum > 0:
            weights[selected] = 0 - maximum
    frequencies = [0] * size
    for p in range(len(second)):
        code = second[p]
        frequencies[code] += 1
    distanceleft = limit
    for turn in range(count):
        value = 0
        index = 0
        for q in range(len(second)):
            letter = second[q]
            if frequencies[letter] > value:
                value = frequencies[letter]
                index = letter
        if value > 0:
            if weights[index] < 0:
                distanceleft += weights[index] - value
            frequencies[index] = 0
    return distanceleft`,
  go: `func distance(first []int, second []int, k int, n int, size int) int {
    a := make([]int, size)
    b := make([]int, size)
    for i := 0; i < len(first); i++ {
        x := first[i]
        a[x]++
    }
    for j := 0; j < len(second); j++ {
        y := second[j]
        b[y]++
    }
    for step := 0; step < k; step++ {
        highest := 0
        code := 0
        for p := 0; p < len(second); p++ {
            symbol := second[p]
            if b[symbol] > highest {
                code = symbol
                highest = b[code]
            }
        }
        if highest > 0 {
            b[code] = 0 - highest
        }
    }
    similarity := 0
    for rank := 0; rank < k; rank++ {
        best := 0
        chosen := 0
        for q := 0; q < len(first); q++ {
            letter := first[q]
            if a[letter] > best {
                chosen = letter
                best = a[chosen]
            }
        }
        if best > 0 {
            a[chosen] = 0
            if b[chosen] < 0 {
                similarity += best - b[chosen]
            }
        }
    }
    return n - similarity
}`,
  rust: `fn distance(left: Vec<i64>, right: Vec<i64>, k: i64, n: i64, size: i64) -> i64 {
    let mut a = vec![0; size as usize];
    let mut b = vec![0; size as usize];
    for i in 0..left.len() as i64 {
        let x = left[i as usize];
        a[x as usize] += 1;
    }
    for j in 0..right.len() as i64 {
        let y = right[j as usize];
        b[y as usize] += 1;
    }
    let mut common = 0;
    for _rank in 0..k {
        let mut maxleft = 0;
        let mut first = 0;
        for p in 0..left.len() as i64 {
            let letter = left[p as usize];
            if a[letter as usize] > maxleft {
                maxleft = a[letter as usize];
                first = letter;
            }
        }
        if maxleft > 0 {
            a[first as usize] = 0 - maxleft;
            if b[first as usize] < 0 {
                common += maxleft - b[first as usize];
            }
        }
        let mut maxright = 0;
        let mut second = 0;
        for q in 0..right.len() as i64 {
            let symbol = right[q as usize];
            if b[symbol as usize] > maxright {
                maxright = b[symbol as usize];
                second = symbol;
            }
        }
        if maxright > 0 {
            b[second as usize] = 0 - maxright;
            if a[second as usize] < 0 {
                common += maxright - a[second as usize];
            }
        }
    }
    return n - common;
}`,
};
