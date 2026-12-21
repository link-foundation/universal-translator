import { withText } from './strings.mjs';

// The expected positions enumerate occupied blocks in atomic number order.
// Periods six and seven reserve column three for the detached rows.
const blocks = [
  [1, 1, 1],
  [1, 18, 18],
  [2, 1, 2],
  [2, 13, 18],
  [3, 1, 2],
  [3, 13, 18],
  [4, 1, 18],
  [5, 1, 18],
  [6, 1, 2],
  [8, 4, 18],
  [6, 4, 18],
  [7, 1, 2],
  [9, 4, 18],
  [7, 4, 18],
];
const periodic = {
  pageid: 14299,
  revision: 419354,
  name: 'position',
  inputs: Array.from({ length: 118 }, (_, i) => [i + 1]),
  expected: blocks.flatMap(([row, first, last]) =>
    Array.from({ length: last - first + 1 }, (_, i) => `${row} ${first + i}`)
  ),
  javascript: `function position(number) {
  const ends = [0, 2, 10, 18, 36, 54, 86, 118];
  let row = 1;
  while (number > ends[row]) {
    row++;
  }
  let col = number - ends[row - 1];
  if (row >= 6 && col >= 3 && col <= 17) {
    row += 2;
    col++;
  } else if (col > 2 || number === 2) {
    col = 18 + number - ends[row];
  }
  return \`\${row} \${col}\`;
}`,
  python: `def position(number):
    ends = [0, 2, 10, 18, 36, 54, 86, 118]
    row = 1
    while number > ends[row]:
        row += 1
    col = number - ends[row - 1]
    if row >= 6 and col >= 3 and col <= 17:
        row += 2
        col += 1
    elif col > 2 or number == 2:
        col = 18 + number - ends[row]
    return f"{row} {col}"`,
  go: `func position(number int) string {
  ends := []int{0, 2, 10, 18, 36, 54, 86, 118}
  row := 1
  for number > ends[row] {
    row++
  }
  col := number - ends[row - 1]
  if row >= 6 && col >= 3 && col <= 17 {
    row += 2
    col++
  } else if col > 2 || number == 2 {
    col = 18 + number - ends[row]
  }
  return fmt.Sprintf("%v %v", row, col)
}`,
  rust: `fn position(number: i64) -> String {
  let ends = vec![0, 2, 10, 18, 36, 54, 86, 118];
  let mut row = 1;
  while number > ends[row as usize] {
    row += 1;
  }
  let mut col = number - ends[(row - 1) as usize];
  if row >= 6 && col >= 3 && col <= 17 {
    row += 2;
    col += 1;
  } else if col > 2 || number == 2 {
    col = 18 + number - ends[row as usize];
  }
  return format!("{} {}", row, col);
}`,
};

// Input is a preorder outline of plain text labels with four spaces per
// level. Each leaf contributes one column to all its ancestors.
const example = `Display an outline as a nested table.
    Parse the outline to a tree,
        measuring the indent of each line,
        translating the indentation to a nested structure,
        and padding the tree to even depth.
    count the leaves descending from each node,
        defining the width of a leaf as 1,
        and the width of a parent node as a sum.
            (The sum of the widths of its children)
    and write out a table with 'colspan' values
        either as a wiki table,
        or as HTML.`.split('\n');
const uneven = [
  'Root',
  '    Leaf',
  '    Branch',
  '        A',
  '        B',
  '            One',
  '            Two',
];
function table(lines, rows) {
  return [
    '<table>',
    ...rows.map(
      (row) =>
        `<tr>${row
          .map(
            ([index, w = 1]) =>
              `<td colspan=${w}>${lines[index]?.trim() ?? ''}</td>`
          )
          .join('')}</tr>`
    ),
    '</table>',
  ].join('\n');
}
const outline = withText({
  pageid: 12606,
  revision: 417246,
  name: 'layout',
  textLists: true,
  inputs: [[example], [uneven]],
  expected: [
    table(example, [
      [[0, 7]],
      [
        [1, 3],
        [5, 2],
        [9, 2],
      ],
      [[2], [3], [4], [6], [7], [10], [11]],
      [[], [], [], [], [8], [], []],
    ]),
    table(uneven, [
      [[0, 4]],
      [[1], [2, 3]],
      [[], [3], [4, 2]],
      [[], [], [5], [6]],
    ]),
  ],
  javascript: `function layout(lines) {
  const size = lines.length;
  const depth = new Array(size + 1).fill(0);
  let height = 0;
  for (let i = 0; i < size; i++) {
    let spaces = 0;
    while (ut_scalar_at(lines[i], spaces) === " ") {
      spaces++;
    }
    depth[i] = Math.floor(spaces / 4);
    if (depth[i] > height) {
      height = depth[i];
    }
  }
  let out = "<table>";
  for (let row = 0; row <= height; row++) {
    out += "\\n<tr>";
    for (let j = 0; j < size; j++) {
      if (depth[j] === row) {
        let span = 1;
        let k = j + 1;
        while (k < size && depth[k] > row) {
          if (depth[k] <= depth[k - 1]) {
            span++;
          }
          k++;
        }
        const label = ut_scalar_slice(lines[j], row * 4, ut_scalar_length(lines[j]));
        out = \`\${out}<td colspan=\${span}>\${label}</td>\`;
      } else if (depth[j] < row && depth[j + 1] <= depth[j]) {
        out += "<td colspan=1></td>";
      }
    }
    out += "</tr>";
  }
  return out + "\\n</table>";
}`,
  python: `def layout(lines):
    size = len(lines)
    depth = [0] * (size + 1)
    height = 0
    for i in range(size):
        spaces = 0
        while ut_scalar_at(lines[i], spaces) == " ":
            spaces += 1
        depth[i] = spaces // 4
        if depth[i] > height:
            height = depth[i]
    out = "<table>"
    for row in range(height + 1):
        out += "\\n<tr>"
        for j in range(size):
            if depth[j] == row:
                span = 1
                k = j + 1
                while k < size and depth[k] > row:
                    if depth[k] <= depth[k - 1]:
                        span += 1
                    k += 1
                label = ut_scalar_slice(lines[j], row * 4, ut_scalar_length(lines[j]))
                out = f"{out}<td colspan={span}>{label}</td>"
            elif depth[j] < row and depth[j + 1] <= depth[j]:
                out += "<td colspan=1></td>"
        out += "</tr>"
    return out + "\\n</table>"`,
  go: `func layout(lines []string) string {
  size := len(lines)
  depth := make([]int, size + 1)
  height := 0
  for i := 0; i < size; i++ {
    spaces := 0
    for ut_scalar_at(lines[i], spaces) == " " {
      spaces++
    }
    depth[i] = spaces / 4
    if depth[i] > height {
      height = depth[i]
    }
  }
  out := "<table>"
  for row := 0; row <= height; row++ {
    out += "\\n<tr>"
    for j := 0; j < size; j++ {
      if depth[j] == row {
        span := 1
        k := j + 1
        for k < size && depth[k] > row {
          if depth[k] <= depth[k - 1] {
            span++
          }
          k++
        }
        label := ut_scalar_slice(lines[j], row * 4, ut_scalar_length(lines[j]))
        out = fmt.Sprintf("%v<td colspan=%v>%v</td>", out, span, label)
      } else if depth[j] < row && depth[j + 1] <= depth[j] {
        out += "<td colspan=1></td>"
      }
    }
    out += "</tr>"
  }
  return out + "\\n</table>"
}`,
  rust: `fn layout(lines: Vec<String>) -> String {
  let size = lines.len() as i64;
  let mut depth = vec![0; (size + 1) as usize];
  let mut height = 0;
  for i in 0..size {
    let mut spaces = 0;
    while ut_scalar_at(&lines[i as usize], spaces) == " " {
      spaces += 1;
    }
    depth[i as usize] = spaces / 4;
    if depth[i as usize] > height {
      height = depth[i as usize];
    }
  }
  let mut out = String::from("<table>");
  for row in 0..height + 1 {
    out.push_str("\\n<tr>");
    for j in 0..size {
      if depth[j as usize] == row {
        let mut span = 1;
        let mut k = j + 1;
        while k < size && depth[k as usize] > row {
          if depth[k as usize] <= depth[(k - 1) as usize] {
            span += 1;
          }
          k += 1;
        }
        let label = ut_scalar_slice(&lines[j as usize], row * 4, ut_scalar_length(&lines[j as usize]));
        out = format!("{}<td colspan={}>{}</td>", out, span, label);
      } else if depth[j as usize] < row && depth[(j + 1) as usize] <= depth[j as usize] {
        out.push_str("<td colspan=1></td>");
      }
    }
    out.push_str("</tr>");
  }
  return format!("{}\\n</table>", out);
}`,
});

const samples = [
  [
    [23, 37, 43, 53, 67, 83],
    [
      95, 21, 94, 12, 99, 4, 70, 75, 83, 93, 52, 80, 57, 5, 53, 86, 65, 17, 92,
      83, 71, 61, 54, 58, 47, 16, 8, 9, 32, 84, 7, 87, 46, 19, 30, 37, 96, 6,
      98, 40, 79, 97, 45, 64, 60, 29, 49, 36, 43, 55,
    ],
  ],
  [
    [14, 18, 249, 312, 389, 392, 513, 591, 634, 720],
    [
      445, 814, 519, 697, 700, 130, 255, 889, 481, 122, 932, 77, 323, 525, 570,
      219, 367, 523, 442, 933, 416, 589, 930, 373, 202, 253, 775, 47, 731, 685,
      293, 126, 133, 450, 545, 100, 741, 583, 763, 306, 655, 267, 248, 477, 549,
      238, 62, 678, 98, 534, 622, 907, 406, 714, 184, 391, 913, 42, 560, 247,
      346, 860, 56, 138, 546, 38, 985, 948, 58, 213, 799, 319, 390, 634, 458,
      945, 733, 507, 916, 123, 345, 110, 720, 917, 313, 845, 426, 9, 457, 628,
      410, 723, 354, 895, 881, 953, 677, 137, 397, 97, 854, 740, 83, 216, 421,
      94, 517, 479, 292, 963, 376, 981, 480, 39, 257, 272, 157, 5, 316, 395,
      787, 942, 456, 242, 759, 898, 576, 67, 298, 425, 894, 435, 831, 241, 989,
      614, 987, 770, 384, 692, 698, 765, 331, 487, 251, 600, 879, 342, 982, 527,
      736, 795, 585, 40, 54, 901, 408, 359, 577, 237, 605, 847, 353, 968, 832,
      205, 838, 427, 876, 959, 686, 646, 835, 127, 621, 892, 443, 198, 988, 791,
      466, 23, 707, 467, 33, 670, 921, 180, 991, 396, 160, 436, 717, 918, 8,
      374, 101, 684, 727, 749,
    ],
  ],
  [
    [1, 4],
    [0, 1, 1, 3, 4, 7],
  ],
  [[], [5, 7]],
  [[4, 6], []],
];
const bins = {
  pageid: 13386,
  revision: 418406,
  name: 'histogram',
  inputs: samples,
  expected: samples.map(([ends, data]) =>
    [...ends, 'inf']
      .map((high, i) => {
        const low = i ? ends[i - 1] : '-inf';
        return `[${low},${high}) ${
          data.filter(
            (x) => (i === 0 || x >= low) && (i === ends.length || x < high)
          ).length
        }`;
      })
      .join('\n')
  ),
  javascript: `function bin_counts(ends, data) {
  const counts = new Array(ends.length + 1).fill(0);
  for (let i = 0; i < data.length; i++) {
    let pos = 0;
    while (pos < ends.length && data[i] >= ends[pos]) {
      pos++;
    }
    counts[pos]++;
  }
  return counts;
}

function report(ends, counts) {
  let out = "";
  let low = "-inf";
  for (let i = 0; i < ends.length; i++) {
    out = \`\${out}[\${low},\${ends[i]}) \${counts[i]}\\n\`;
    low = \`\${ends[i]}\`;
  }
  return \`\${out}[\${low},inf) \${counts[ends.length]}\`;
}

function histogram(ends, data) {
  return report(ends, bin_counts(ends, data));
}`,
  python: `def bin_counts(ends, data):
    counts = [0] * (len(ends) + 1)
    for i in range(len(data)):
        pos = 0
        while pos < len(ends) and data[i] >= ends[pos]:
            pos += 1
        counts[pos] += 1
    return counts

def report(ends, counts):
    out = ""
    low = "-inf"
    for i in range(len(ends)):
        out = f"{out}[{low},{ends[i]}) {counts[i]}\\n"
        low = f"{ends[i]}"
    return f"{out}[{low},inf) {counts[len(ends)]}"

def histogram(ends, data):
    return report(ends, bin_counts(ends, data))`,
  go: `func bin_counts(ends []int, data []int) []int {
  counts := make([]int, len(ends) + 1)
  for i := 0; i < len(data); i++ {
    pos := 0
    for pos < len(ends) && data[i] >= ends[pos] {
      pos++
    }
    counts[pos]++
  }
  return counts
}

func report(ends []int, counts []int) string {
  out := ""
  low := "-inf"
  for i := 0; i < len(ends); i++ {
    out = fmt.Sprintf("%v[%v,%v) %v\\n", out, low, ends[i], counts[i])
    low = fmt.Sprintf("%v", ends[i])
  }
  return fmt.Sprintf("%v[%v,inf) %v", out, low, counts[len(ends)])
}

func histogram(ends []int, data []int) string {
  return report(ends, bin_counts(ends, data))
}`,
  rust: `fn bin_counts(ends: Vec<i64>, data: Vec<i64>) -> Vec<i64> {
  let mut counts = vec![0; ends.len() + 1];
  for i in 0..data.len() as i64 {
    let mut pos = 0;
    while pos < ends.len() as i64 && data[i as usize] >= ends[pos as usize] {
      pos += 1;
    }
    counts[pos as usize] += 1;
  }
  return counts;
}

fn report(ends: Vec<i64>, counts: Vec<i64>) -> String {
  let mut out = String::new();
  let mut low = String::from("-inf");
  for i in 0..ends.len() as i64 {
    out = format!("{}[{},{}) {}\\n", out, low, ends[i as usize], counts[i as usize]);
    low = format!("{}", ends[i as usize]);
  }
  return format!("{}[{},inf) {}", out, low, counts[ends.len()]);
}

fn histogram(ends: Vec<i64>, data: Vec<i64>) -> String {
  return report(ends.clone(), bin_counts(ends, data));
}`,
};
export const tableLayouts = [periodic, outline, bins];
