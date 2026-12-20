const groups = [
  ['English', 'Swede', 'Dane', 'Norwegian', 'German'],
  ['red', 'green', 'white', 'yellow', 'blue'],
  ['dog', 'bird', 'cat', 'horse', 'zebra'],
  ['tea', 'coffee', 'milk', 'beer', 'water'],
  ['Pall Mall', 'Dunhill', 'Blend', 'Blue Master', 'Prince'],
];
// Each triple gives two attributes and their relationship (same house,
// immediately to the left, or next door). Slots 25 and 26 anchor houses 1 and 3.
const clues = [
  [0, 5, 0],
  [1, 10, 0],
  [2, 15, 0],
  [6, 7, 1],
  [6, 16, 0],
  [20, 11, 0],
  [8, 21, 0],
  [17, 26, 0],
  [3, 25, 0],
  [22, 12, 2],
  [13, 21, 2],
  [23, 18, 0],
  [4, 24, 0],
  [3, 9, 2],
  [19, 22, 2],
];
const order = [
  3, 17, 9, 0, 5, 6, 7, 16, 8, 21, 13, 2, 15, 4, 24, 1, 10, 20, 11, 23, 18, 22,
  12, 19, 14,
];
const solution = [
  ['Norwegian', 'yellow', 'cat', 'water', 'Dunhill'],
  ['Dane', 'blue', 'horse', 'tea', 'Blend'],
  ['English', 'red', 'bird', 'milk', 'Pall Mall'],
  ['German', 'green', 'zebra', 'coffee', 'Prince'],
  ['Swede', 'white', 'dog', 'beer', 'Blue Master'],
];
const zebra = {
  pageid: 8192,
  revision: 418132,
  name: 'solve',
  textLists: [0],
  inputs: [[groups.flat(), order, clues.flat()]],
  expected: [`1 German\n${solution.map((row) => row.join(' | ')).join('\n')}`],
  javascript: `function solve(names, order, clues) {
  const house = new Array(27).fill(0);
  house[25] = 1;
  house[26] = 3;
  const answer = new Array(25).fill(0);
  let zebra = 0;
  let count = 0;
  let depth = 0;
  while (depth >= 0) {
    const id = order[depth];
    if (house[id] === 5) {
      house[id] = 0;
      depth--;
    } else {
      house[id]++;
      let valid = 1;
      const first = Math.floor(id / 5) * 5;
      for (let j = first; j < first + 5; j++) {
        if (j !== id && house[j] === house[id]) valid = 0;
      }
      let k = 0;
      while (k < clues.length && valid === 1) {
        const a = house[clues[k]];
        const b = house[clues[k + 1]];
        const kind = clues[k + 2];
        const diff = b - a;
        if (a > 0 && b > 0 && ((kind === 0 && diff !== 0) || (kind === 1 && diff !== 1) || (kind === 2 && diff * diff !== 1))) valid = 0;
        k += 3;
      }
      if (valid === 1) {
        if (depth < 24) {
          depth++;
        } else {
          count++;
          for (let t = 0; t < 25; t++) {
            answer[(house[t] - 1) * 5 + Math.floor(t / 5)] = t;
          }
          zebra = (house[14] - 1) * 5;
        }
      }
    }
  }
  let out = \`\${count} \`;
  out += names[answer[zebra]];
  for (let i = 0; i < 25; i++) {
    if (i % 5 === 0) out += "\\n";
    else out += " | ";
    out += names[answer[i]];
  }
  return out;
}`,
  python: `def solve(names, order, clues):
    house = [0] * 27
    house[25] = 1
    house[26] = 3
    answer = [0] * 25
    zebra = 0
    count = 0
    depth = 0
    while depth >= 0:
        item = order[depth]
        if house[item] == 5:
            house[item] = 0
            depth -= 1
        else:
            house[item] += 1
            valid = 1
            first = (item // 5) * 5
            for j in range(first, first + 5):
                if j != item and house[j] == house[item]:
                    valid = 0
            k = 0
            while k < len(clues) and valid == 1:
                a = house[clues[k]]
                b = house[clues[k + 1]]
                kind = clues[k + 2]
                diff = b - a
                if a > 0 and b > 0 and ((kind == 0 and diff != 0) or (kind == 1 and diff != 1) or (kind == 2 and diff * diff != 1)):
                    valid = 0
                k += 3
            if valid == 1:
                if depth < 24:
                    depth += 1
                else:
                    count += 1
                    for t in range(25):
                        answer[(house[t] - 1) * 5 + t // 5] = t
                    zebra = (house[14] - 1) * 5
    out = f"{count} "
    out += names[answer[zebra]]
    for i in range(25):
        if i % 5 == 0:
            out += "\\n"
        else:
            out += " | "
        out += names[answer[i]]
    return out`,
  go: `func solve(names []string, order []int, clues []int) string {
  house := make([]int, 27)
  house[25] = 1
  house[26] = 3
  answer := make([]int, 25)
  zebra := 0
  count := 0
  depth := 0
  for depth >= 0 {
    id := order[depth]
    if house[id] == 5 {
      house[id] = 0
      depth--
    } else {
      house[id]++
      valid := 1
      first := (id / 5) * 5
      for j := first; j < first + 5; j++ {
        if j != id && house[j] == house[id] { valid = 0 }
      }
      k := 0
      for k < len(clues) && valid == 1 {
        a := house[clues[k]]
        b := house[clues[k + 1]]
        kind := clues[k + 2]
        diff := b - a
        if a > 0 && b > 0 && ((kind == 0 && diff != 0) || (kind == 1 && diff != 1) || (kind == 2 && diff * diff != 1)) { valid = 0 }
        k += 3
      }
      if valid == 1 {
        if depth < 24 {
          depth++
        } else {
          count++
          for t := 0; t < 25; t++ {
            answer[(house[t] - 1) * 5 + t / 5] = t
          }
          zebra = (house[14] - 1) * 5
        }
      }
    }
  }
  out := fmt.Sprintf("%v ", count)
  out += names[answer[zebra]]
  for i := 0; i < 25; i++ {
    if i % 5 == 0 { out += "\\n" } else { out += " | " }
    out += names[answer[i]]
  }
  return out
}`,
  rust: `fn solve(names: Vec<String>, order: Vec<i64>, clues: Vec<i64>) -> String {
  let mut house = vec![0; 27];
  house[25] = 1;
  house[26] = 3;
  let mut answer = vec![0; 25];
  let mut zebra = 0;
  let mut count = 0;
  let mut depth = 0;
  while depth >= 0 {
    let id = order[depth as usize];
    if house[id as usize] == 5 {
      house[id as usize] = 0;
      depth -= 1;
    } else {
      house[id as usize] += 1;
      let mut valid = 1;
      let first = (id / 5) * 5;
      for j in first..first + 5 {
        if j != id && house[j as usize] == house[id as usize] { valid = 0; }
      }
      let mut k = 0;
      while k < clues.len() as i64 && valid == 1 {
        let a = house[clues[k as usize] as usize];
        let b = house[clues[(k + 1) as usize] as usize];
        let kind = clues[(k + 2) as usize];
        let diff = b - a;
        if a > 0 && b > 0 && ((kind == 0 && diff != 0) || (kind == 1 && diff != 1) || (kind == 2 && diff * diff != 1)) { valid = 0; }
        k += 3;
      }
      if valid == 1 {
        if depth < 24 {
          depth += 1;
        } else {
          count += 1;
          for t in 0..25 {
            answer[((house[t as usize] - 1) * 5 + t / 5) as usize] = t;
          }
          zebra = (house[14] - 1) * 5;
        }
      }
    }
  }
  let mut out = format!("{} ", count);
  out.push_str(&names[answer[zebra as usize] as usize]);
  for i in 0..25 {
    if i % 5 == 0 { out.push_str("\\n"); } else { out.push_str(" | "); }
    out.push_str(&names[answer[i as usize] as usize]);
  }
  out
}`,
};
export const houseClues = [zebra];
