const puzzle = [
  '05132231',
  '05505246',
  '43036620',
  '06235126',
  '11300245',
  '21433466',
  '64515414',
];
// Build the second board in mixed horizontal and vertical pairs by
// laying all 28 double-six dominoes on a tiled rectangle.
function custom() {
  const tiles = Array.from({ length: 7 }, (_, i) =>
    Array.from({ length: i + 1 }, (_, j) => [i, j])
  ).flat();
  const cells = Array(56);
  for (let i = 0; i < 56; i++) {
    if (cells[i] !== undefined) {
      continue;
    }
    const step = i < 16 && i % 8 < 4 ? 8 : 1;
    const [a, b] = tiles.splice((5 * i + 3) % tiles.length, 1)[0];
    cells[i] = a;
    cells[i + step] = b;
  }
  return cells;
}
const boards = [puzzle.join('').split('').map(Number), custom()];
// Certificates identify cells by row-major index. Each board must use
// every unordered pair exactly once and every cell exactly once.
const placements = [
  [
    [0, 1],
    [2, 3],
    [4, 12],
    [5, 6],
    [7, 15],
    [8, 16],
    [9, 10],
    [11, 19],
    [13, 14],
    [17, 25],
    [18, 26],
    [20, 21],
    [22, 30],
    [23, 31],
    [24, 32],
    [27, 28],
    [29, 37],
    [33, 41],
    [34, 42],
    [35, 36],
    [38, 46],
    [39, 47],
    [40, 48],
    [43, 44],
    [45, 53],
    [49, 50],
    [51, 52],
    [54, 55],
  ],
  [
    [0, 8],
    [1, 9],
    [2, 10],
    [3, 4],
    [5, 13],
    [6, 7],
    [11, 12],
    [14, 15],
    [16, 17],
    [18, 19],
    [20, 21],
    [22, 23],
    [24, 25],
    [26, 27],
    [28, 29],
    [30, 31],
    [32, 33],
    [34, 35],
    [36, 37],
    [38, 39],
    [40, 41],
    [42, 43],
    [44, 45],
    [46, 47],
    [48, 49],
    [50, 51],
    [52, 53],
    [54, 55],
  ],
];
function validate(path, index) {
  const cells = boards[index],
    drawing = Array(56).fill(''),
    seen = new Set();
  for (const [a, b] of path) {
    const horizontal = b === a + 1 && a % 8 !== 7;
    if ((!horizontal && b !== a + 8) || drawing[a] || drawing[b]) {
      throw new Error('Invalid placement');
    }
    seen.add([cells[a], cells[b]].sort().join());
    drawing[a] = horizontal ? '>' : 'v';
    drawing[b] = horizontal ? '<' : '^';
  }
  if (seen.size !== 28 || drawing.includes('')) {
    throw new Error('Incomplete domino set');
  }
  return drawing.join('').match(/.{8}/g).join('\n');
}
const dominoes = {
  pageid: 13998,
  revision: 418220,
  name: 'tiles',
  inputs: boards.map((cells) => [cells]),
  expected: placements.map(validate),
  javascript: `function tiles(cells) {
  const links = new Array(56).fill(0);
  const used = new Array(49).fill(0);
  const tried = new Array(29).fill(0);
  const starts = new Array(28).fill(0);
  let depth = 0;
  while (depth >= 0 && depth < 28) {
    if (tried[depth] === 2) {
      tried[depth] = 0;
      depth--;
      if (depth >= 0) {
        const first = starts[depth];
        const last = first + links[first];
        used[cells[first] * 7 + cells[last]] = 0;
        links[first] = 0;
        links[last] = 0;
      }
    } else {
      let a = 0;
      while (links[a] !== 0) {
        a++;
      }
      const step = 1 + 7 * tried[depth];
      tried[depth]++;
      const b = a + step;
      if (b < 56 && (step === 8 || a % 8 < 7) && links[b] === 0) {
        const key = cells[a] * 7 + cells[b];
        if (used[key] === 0 && used[cells[b] * 7 + cells[a]] === 0) {
          used[key] = 1;
          links[a] = step;
          links[b] = -step;
          starts[depth] = a;
          depth++;
        }
      }
    }
  }
  let out = "";
  for (let i = 0; i < 56; i++) {
    if (i > 0 && i % 8 === 0) {
      out += "\\n";
    }
    if (links[i] === 1) {
      out += ">";
    } else if (links[i] === -1) {
      out += "<";
    } else if (links[i] === 8) {
      out += "v";
    } else if (links[i] === -8) {
      out += "^";
    } else {
      return "none";
    }
  }
  return out;
}`,
  python: `def tiles(cells):
    links = [0] * 56
    used = [0] * 49
    tried = [0] * 29
    starts = [0] * 28
    depth = 0
    while depth >= 0 and depth < 28:
        if tried[depth] == 2:
            tried[depth] = 0
            depth -= 1
            if depth >= 0:
                first = starts[depth]
                last = first + links[first]
                used[cells[first] * 7 + cells[last]] = 0
                links[first] = 0
                links[last] = 0
        else:
            a = 0
            while links[a] != 0:
                a += 1
            step = 1 + 7 * tried[depth]
            tried[depth] += 1
            b = a + step
            if b < 56 and (step == 8 or a % 8 < 7) and links[b] == 0:
                key = cells[a] * 7 + cells[b]
                if used[key] == 0 and used[cells[b] * 7 + cells[a]] == 0:
                    used[key] = 1
                    links[a] = step
                    links[b] = -step
                    starts[depth] = a
                    depth += 1
    out = ""
    for i in range(56):
        if i > 0 and i % 8 == 0:
            out += "\\n"
        if links[i] == 1:
            out += ">"
        elif links[i] == -1:
            out += "<"
        elif links[i] == 8:
            out += "v"
        elif links[i] == -8:
            out += "^"
        else:
            return "none"
    return out`,
  go: `func tiles(cells []int) string {
  links := make([]int, 56)
  used := make([]int, 49)
  tried := make([]int, 29)
  starts := make([]int, 28)
  depth := 0
  for depth >= 0 && depth < 28 {
    if tried[depth] == 2 {
      tried[depth] = 0
      depth--
      if depth >= 0 {
        first := starts[depth]
        last := first + links[first]
        used[cells[first] * 7 + cells[last]] = 0
        links[first] = 0
        links[last] = 0
      }
    } else {
      a := 0
      for links[a] != 0 {
        a++
      }
      step := 1 + 7 * tried[depth]
      tried[depth]++
      b := a + step
      if b < 56 && (step == 8 || a % 8 < 7) && links[b] == 0 {
        key := cells[a] * 7 + cells[b]
        if used[key] == 0 && used[cells[b] * 7 + cells[a]] == 0 {
          used[key] = 1
          links[a] = step
          links[b] = -step
          starts[depth] = a
          depth++
        }
      }
    }
  }
  out := ""
  for i := 0; i < 56; i++ {
    if i > 0 && i % 8 == 0 {
      out += "\\n"
    }
    if links[i] == 1 {
      out += ">"
    } else if links[i] == -1 {
      out += "<"
    } else if links[i] == 8 {
      out += "v"
    } else if links[i] == -8 {
      out += "^"
    } else {
      return "none"
    }
  }
  return out
}`,
  rust: `fn tiles(cells: Vec<i64>) -> String {
  let mut links = vec![0; 56];
  let mut used = vec![0; 49];
  let mut tried = vec![0; 29];
  let mut starts = vec![0; 28];
  let mut depth = 0;
  while depth >= 0 && depth < 28 {
    if tried[depth as usize] == 2 {
      tried[depth as usize] = 0;
      depth -= 1;
      if depth >= 0 {
        let first = starts[depth as usize];
        let last = first + links[first as usize];
        used[(cells[first as usize] * 7 + cells[last as usize]) as usize] = 0;
        links[first as usize] = 0;
        links[last as usize] = 0;
      }
    } else {
      let mut a = 0;
      while links[a as usize] != 0 {
        a += 1;
      }
      let step = 1 + 7 * tried[depth as usize];
      tried[depth as usize] += 1;
      let b = a + step;
      if b < 56 && (step == 8 || a % 8 < 7) && links[b as usize] == 0 {
        let key = cells[a as usize] * 7 + cells[b as usize];
        if used[key as usize] == 0 && used[(cells[b as usize] * 7 + cells[a as usize]) as usize] == 0 {
          used[key as usize] = 1;
          links[a as usize] = step;
          links[b as usize] = -step;
          starts[depth as usize] = a;
          depth += 1;
        }
      }
    }
  }
  let mut out = String::new();
  for i in 0..56 {
    if i > 0 && i % 8 == 0 {
      out.push_str("\\n");
    }
    if links[i as usize] == 1 {
      out.push_str(">");
    } else if links[i as usize] == -1 {
      out.push_str("<");
    } else if links[i as usize] == 8 {
      out.push_str("v");
    } else if links[i as usize] == -8 {
      out.push_str("^");
    } else {
      return String::from("none");
    }
  }
  return out;
}`,
};
export const dominoCover = [dominoes];
