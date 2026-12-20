// Pinned avalanche, stable sums in both orders and the recurrent identity.
const first = [1, 2, 0, 2, 1, 1, 0, 1, 3],
  second = [2, 1, 3, 1, 0, 1, 0, 1, 0];
const full = Array(9).fill(3),
  identity = [2, 1, 2, 1, 0, 1, 2, 1, 2];
const sand = {
  pageid: 12964,
  revision: 417102,
  name: 'pile',
  inputs: [
    [[4, 3, 3, 3, 1, 2, 0, 2, 3], Array(9).fill(0)],
    [first, second],
    [second, first],
    [full, identity],
    [identity, identity],
  ],
  expected: [
    '210\n033\n123',
    '333\n312\n023',
    '333\n312\n023',
    '333\n333\n333',
    '212\n101\n212',
  ],
  javascript: `function pile(left, right) {
  const sums = new Array(9).fill(0);
  for (let i = 0; i < 9; i++) {
    sums[i] = left[i] + right[i];
  }
  let changed = 1;
  while (changed === 1) {
    changed = 0;
    for (let j = 0; j < 9; j++) {
      if (sums[j] >= 4) {
        changed = 1;
        sums[j] -= 4;
        if (j >= 3) {
          sums[j - 3]++;
        }
        if (j < 6) {
          sums[j + 3]++;
        }
        if (j % 3 > 0) {
          sums[j - 1]++;
        }
        if (j % 3 < 2) {
          sums[j + 1]++;
        }
      }
    }
  }
  let out = "";
  for (let k = 0; k < 9; k++) {
    if (k > 0 && k % 3 === 0) {
      out += "\\n";
    }
    const value = sums[k];
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def pile(left, right):
    sums = [0] * 9
    for i in range(9):
        sums[i] = left[i] + right[i]
    changed = 1
    while changed == 1:
        changed = 0
        for j in range(9):
            if sums[j] >= 4:
                changed = 1
                sums[j] -= 4
                if j >= 3:
                    sums[j - 3] += 1
                if j < 6:
                    sums[j + 3] += 1
                if j % 3 > 0:
                    sums[j - 1] += 1
                if j % 3 < 2:
                    sums[j + 1] += 1
    out = ""
    for k in range(9):
        if k > 0 and k % 3 == 0:
            out += "\\n"
        value = sums[k]
        out = f"{out}{value}"
    return out`,
  go: `func pile(left []int, right []int) string {
  sums := make([]int, 9)
  for i := 0; i < 9; i++ {
    sums[i] = left[i] + right[i]
  }
  changed := 1
  for changed == 1 {
    changed = 0
    for j := 0; j < 9; j++ {
      if sums[j] >= 4 {
        changed = 1
        sums[j] -= 4
        if j >= 3 {
          sums[j - 3]++
        }
        if j < 6 {
          sums[j + 3]++
        }
        if j % 3 > 0 {
          sums[j - 1]++
        }
        if j % 3 < 2 {
          sums[j + 1]++
        }
      }
    }
  }
  out := ""
  for k := 0; k < 9; k++ {
    if k > 0 && k % 3 == 0 {
      out += "\\n"
    }
    value := sums[k]
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn pile(left: Vec<i64>, right: Vec<i64>) -> String {
  let mut sums = vec![0; 9];
  for i in 0..9 {
    sums[i as usize] = left[i as usize] + right[i as usize];
  }
  let mut changed = 1;
  while changed == 1 {
    changed = 0;
    for j in 0..9 {
      if sums[j as usize] >= 4 {
        changed = 1;
        sums[j as usize] -= 4;
        if j >= 3 {
          sums[(j - 3) as usize] += 1;
        }
        if j < 6 {
          sums[(j + 3) as usize] += 1;
        }
        if j % 3 > 0 {
          sums[(j - 1) as usize] += 1;
        }
        if j % 3 < 2 {
          sums[(j + 1) as usize] += 1;
        }
      }
    }
  }
  let mut out = String::new();
  for k in 0..9 {
    if k > 0 && k % 3 == 0 {
      out.push_str("\\n");
    }
    let value = sums[k as usize];
    out = format!("{}{}", out, value);
  }
  return out;
}`,
};
export const gridModels = [sand];
