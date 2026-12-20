import { withText } from './strings.mjs';

// Store scores as integer tenths. A blank visit date does not exclude
// a score and a blank score does not exclude the date.
const patients = [
  [1001, 'Hopper'],
  [4004, 'Wirth'],
  [3003, 'Kemeny'],
  [2002, 'Gosling'],
  [5005, 'Kurtz'],
].sort((a, b) => a[0] - b[0]);
const records = [
  [2002, '09-10', 6.8],
  [1001, '09-17', 5.5],
  [4004, '09-24', 8.4],
  [2002, '10-08', null],
  [1001, '', 6.6],
  [3003, '11-12', null],
  [4004, '11-05', 7.0],
  [1001, '11-19', 5.3],
];
const dateOf = (day) => (day ? `2020-${day}` : '');
const scores = records
  .map(([, , v]) => (v === null ? -1 : Math.round(v * 10)))
  .join(', ');
const visits = withText({
  pageid: 13300,
  revision: 416832,
  name: 'aggregate',
  textLists: true,
  inputs: [
    [
      patients.map(([id]) => String(id)),
      patients.map(([, name]) => name),
      records.map(([id]) => String(id)),
      records.map(([, day]) => dateOf(day)),
    ],
  ],
  expected: [
    patients
      .map(([id, name]) => {
        const subset = records.filter(([other]) => other === id);
        const latest =
          subset
            .map(([, day]) => dateOf(day))
            .sort()
            .at(-1) ?? '';
        const numbers = subset.map(([, , v]) => v).filter((v) => v !== null);
        const total = numbers.reduce((a, b) => a + b, 0);
        return [
          id,
          name,
          latest,
          numbers.length ? total.toFixed(1) : '',
          numbers.length ? (total / numbers.length).toFixed(2) : '',
        ].join('|');
      })
      .join('\n'),
  ],
  javascript: `function aggregate(ids, names, owners, dates) {
  const values = [${scores}];
  let out = "";
  for (let i = 0; i < ids.length; i++) {
    let count = 0;
    let sum = 0;
    let latest = "";
    for (let j = 0; j < owners.length; j++) {
      if (owners[j] === ids[i]) {
        if (ut_scalar_compare(latest, dates[j]) < 0) {
          latest = dates[j];
        }
        if (values[j] >= 0) {
          count++;
          sum += values[j];
        }
      }
    }
    if (i > 0) {
      out += "\\n";
    }
    out += ids[i] + "|" + names[i] + "|" + latest + "|";
    if (count > 0) {
      const mean = Math.floor((20 * sum + count) / (count * 2));
      const whole = Math.floor(sum / 10);
      const digit = sum % 10;
      const units = Math.floor(mean / 100);
      const tenths = Math.floor(mean / 10) % 10;
      const hundredths = mean % 10;
      out = \`\${out}\${whole}.\${digit}|\${units}.\${tenths}\${hundredths}\`;
    } else {
      out += "|";
    }
  }
  return out;
}`,
  python: `def aggregate(ids, names, owners, dates):
    values = [${scores}]
    n = len(ids)
    sums = [0] * n
    counts = [0] * n
    latest = [""] * n
    for j in range(len(owners)):
        for i in range(n):
            if owners[j] == ids[i]:
                if ut_scalar_compare(dates[j], latest[i]) > 0:
                    latest[i] = dates[j]
                if values[j] >= 0:
                    sums[i] += values[j]
                    counts[i] += 1
    out = ""
    for k in range(n):
        if k > 0:
            out += "\\n"
        out += ids[k] + "|" + names[k] + "|" + latest[k] + "|"
        if counts[k] > 0:
            total = sums[k]
            average = (total * 10 + counts[k] // 2) // counts[k]
            a = total // 10
            b = total % 10
            c = average // 100
            d = average // 10 % 10
            e = average % 10
            out = f"{out}{a}.{b}|{c}.{d}{e}"
        else:
            out += "|"
    return out`,
  go: `func aggregate(ids []string, names []string, owners []string, dates []string) string {
    scores := []int{${scores}}
    out := ""
    for i := 0; i < len(ids); i++ {
        last := ""
        sum := 0
        count := 0
        for j := len(owners) - 1; j >= 0; j-- {
            if owners[j] == ids[i] {
                if scores[j] >= 0 {
                    sum += scores[j]
                    count++
                }
                if ut_scalar_compare(last, dates[j]) < 0 {
                    last = dates[j]
                }
            }
        }
        if i > 0 {
            out += "\\n"
        }
        out += ids[i] + "|" + names[i] + "|" + last + "|"
        if count == 0 {
            out += "|"
        } else {
            mean := (sum * 10 + count / 2) / count
            a := sum / 10
            b := sum % 10
            c := mean / 100
            d := mean / 10 % 10
            e := mean % 10
            out = fmt.Sprintf("%v%v.%v|%v.%v%v", out, a, b, c, d, e)
        }
    }
    return out
}`,
  rust: `fn aggregate(ids: Vec<String>, names: Vec<String>, owners: Vec<String>, dates: Vec<String>) -> String {
    let scores = vec![${scores}];
    let mut result = String::new();
    for i in 0..ids.len() as i64 {
        let mut last = String::new();
        let mut total = 0;
        let mut count = 0;
        for j in 0..owners.len() as i64 {
            if owners[j as usize] == ids[i as usize] {
                if ut_scalar_compare(&dates[j as usize], &last) > 0 {
                    last = dates[j as usize].clone();
                }
                let score = scores[j as usize];
                if score >= 0 {
                    count += 1;
                    total += score;
                }
            }
        }
        if i > 0 {
            result.push_str("\\n");
        }
        result.push_str(&ids[i as usize]);
        result.push_str("|");
        result.push_str(&names[i as usize]);
        result.push_str("|");
        result.push_str(&last);
        result.push_str("|");
        if count > 0 {
            let mean = (total * 10 + count / 2) / count;
            let a = total / 10;
            let b = total % 10;
            let c = mean / 100;
            let d = (mean / 10) % 10;
            let e = mean % 10;
            result = format!("{}{}.{}|{}.{}{}", result, a, b, c, d, e);
        } else {
            result.push_str("|");
        }
    }
    return result;
}`,
});

const spaced = [
  'zeta',
  '    beta',
  '    gamma',
  '        lambda',
  '        kappa',
  '        mu',
  '    delta',
  'alpha',
  '    theta',
  '    iota',
  '    epsilon',
];
const tabbed = [
  'zeta',
  '\tgamma',
  '\t\tmu',
  '\t\tlambda',
  '\t\tkappa',
  '\tdelta',
  '\tbeta',
  'alpha',
  '\ttheta',
  '\tiota',
  '\tepsilon',
];
const mixed = [
  'alpha',
  '    epsilon',
  '\tiota',
  '    theta',
  'zeta',
  '    beta',
  '    delta',
  '    gamma',
  '    \tkappa',
  '        lambda',
  '        mu',
];
const uneven = [
  'zeta',
  '    beta',
  '   gamma',
  '        lambda',
  '         kappa',
  '        mu',
  '    delta',
  'alpha',
  '    theta',
  '    iota',
  '    epsilon',
];
const outlines = [
  spaced,
  tabbed,
  mixed,
  uneven,
  ['r', '  b', '    j', '  b', '    a', 'a'],
  ['z', 'a'],
  [],
].flatMap((a) => [
  [a, 1],
  [a, -1],
]);
// The oracle builds a tree. The programs keep their input rows intact
// and rotate whole sibling subtrees in an index vector.
function sortedTree(lines, direction) {
  const levels = lines.map((s) => s.match(/^[ \t]*/)[0]);
  const chars = new Set(levels.join(''));
  if (chars.size > 1) {
    return 'mixed indentation';
  }
  const unit = levels.find((x) => x.length)?.length ?? 1;
  const roots = [];
  const stack = [roots];
  for (const [i, line] of lines.entries()) {
    const depth = levels[i].length / unit;
    if (!Number.isInteger(depth) || depth >= stack.length) {
      return 'invalid width';
    }
    const children = [];
    stack[depth].push({ line, children });
    stack.length = depth + 1;
    stack.push(children);
  }
  function visit(nodes) {
    return nodes
      .sort(
        (a, b) => direction * (a.line < b.line ? -1 : a.line > b.line ? 1 : 0)
      )
      .flatMap(({ line, children }) => [line, ...visit(children)]);
  }
  return visit(roots).join('\n');
}
const outline = withText({
  pageid: 13010,
  revision: 417639,
  name: 'sort_outline',
  textLists: true,
  inputs: outlines,
  expected: outlines.map(([lines, d]) => sortedTree(lines, d)),
  javascript: `function sort_outline(lines, direction) {
  const size = lines.length;
  const depth = new Array(size).fill(0);
  const order = new Array(size).fill(0);
  let unit = 0;
  let indent = "";
  for (let i = 0; i < size; i++) {
    order[i] = i;
    const line = lines[i];
    let w = 0;
    while (w < ut_scalar_length(line) && (ut_scalar_at(line, w) === " " || ut_scalar_at(line, w) === "\\t")) {
      const c = ut_scalar_at(line, w);
      if (indent !== "" && indent !== c) {
        return "mixed indentation";
      }
      indent = c;
      w++;
    }
    if (w > 0) {
      if (unit === 0) {
        unit = w;
      }
      if (i === 0 || w % unit !== 0 || w > depth[i - 1] + unit) {
        return "invalid width";
      }
    }
    depth[i] = w;
  }
  let out = "";
  for (let p = 0; p < size; p++) {
    const level = depth[order[p]];
    let best = p;
    let j = p + 1;
    while (j < size && depth[order[j]] >= level) {
      if (depth[order[j]] === level && direction * ut_scalar_compare(lines[order[j]], lines[order[best]]) < 0) {
        best = j;
      }
      j++;
    }
    if (best !== p) {
      let end = best + 1;
      while (end < size && depth[order[end]] > level) {
        end++;
      }
      for (let offset = 0; offset < end - best; offset++) {
        const saved = order[best + offset];
        for (let k = best + offset; k > p + offset; k--) {
          order[k] = order[k - 1];
        }
        order[p + offset] = saved;
      }
    }
    if (p > 0) {
      out += "\\n";
    }
    out += lines[order[p]];
  }
  return out;
}`,
  python: `def sort_outline(lines, direction):
    n = len(lines)
    depth = [0] * n
    order = [0] * n
    indent = ""
    step = 0
    previous = 0
    for i in range(n):
        order[i] = i
        k = 0
        while k < ut_scalar_length(lines[i]) and (ut_scalar_at(lines[i], k) == " " or ut_scalar_at(lines[i], k) == "\\t"):
            c = ut_scalar_at(lines[i], k)
            if indent != "" and c != indent:
                return "mixed indentation"
            indent = c
            k += 1
        if k > 0:
            if step == 0:
                step = k
            if k % step != 0 or i == 0 or k > previous + step:
                return "invalid width"
        depth[i] = k
        previous = k
    result = ""
    temp = [0] * n
    for p in range(n):
        level = depth[order[p]]
        best = p
        j = p + 1
        while j < n and depth[order[j]] >= level:
            if depth[order[j]] == level and direction * ut_scalar_compare(lines[order[best]], lines[order[j]]) > 0:
                best = j
            j += 1
        if best > p:
            stop = best + 1
            while stop < n and depth[order[stop]] > level:
                stop += 1
            for t in range(best, stop):
                temp[t - best] = order[t]
            for a in range(p, best):
                temp[stop - best + a - p] = order[a]
            for b in range(p, stop):
                order[b] = temp[b - p]
        if p > 0:
            result += "\\n"
        result += lines[order[p]]
    return result`,
  go: `func sort_outline(lines []string, direction int) string {
    n := len(lines)
    widths := make([]int, n)
    order := make([]int, n)
    prefix := ""
    step := 0
    for i := 0; i < n; i++ {
        order[i] = i
        w := 0
        for w < ut_scalar_length(lines[i]) && (ut_scalar_at(lines[i], w) == " " || ut_scalar_at(lines[i], w) == "\\t") {
            ch := ut_scalar_at(lines[i], w)
            if prefix != "" && prefix != ch {
                return "mixed indentation"
            }
            prefix = ch
            w++
        }
        if w > 0 {
            if step == 0 {
                step = w
            }
            if i == 0 || w % step != 0 || w > widths[i - 1] + step {
                return "invalid width"
            }
        }
        widths[i] = w
    }
    result := ""
    for p := 0; p < n; p++ {
        level := widths[order[p]]
        best := p
        j := p + 1
        for j < n && widths[order[j]] >= level {
            if widths[order[j]] == level && direction * ut_scalar_compare(lines[order[j]], lines[order[best]]) < 0 {
                best = j
            }
            j++
        }
        if best != p {
            end := best + 1
            for end < n && widths[order[end]] > level {
                end++
            }
            for gap := best - p; gap > 0; gap-- {
                saved := order[best - 1]
                for k := best; k < end; k++ {
                    order[k - 1] = order[k]
                }
                order[end - 1] = saved
                best--
                end--
            }
        }
        if p > 0 {
            result += "\\n"
        }
        result += lines[order[p]]
    }
    return result
}`,
  rust: `fn sort_outline(lines: Vec<String>, direction: i64) -> String {
    let n = lines.len() as i64;
    let mut order = vec![0; n as usize];
    let mut depth = vec![0; n as usize];
    let mut width = 0;
    let mut previous = 0;
    let mut prefix = String::new();
    for i in 0..n {
        order[i as usize] = i;
        let mut w = 0;
        while w < ut_scalar_length(&lines[i as usize]) && (ut_scalar_at(&lines[i as usize], w) == " " || ut_scalar_at(&lines[i as usize], w) == "\\t") {
            let c = ut_scalar_at(&lines[i as usize], w);
            if prefix != "" && prefix != c {
                return String::from("mixed indentation");
            }
            prefix = c;
            w += 1;
        }
        if w > 0 {
            if width == 0 {
                width = w;
            }
            if i == 0 || w % width != 0 || w > previous + width {
                return String::from("invalid width");
            }
        }
        depth[i as usize] = w;
        previous = w;
    }
    let mut out = String::new();
    for p in 0..n {
        let level = depth[order[p as usize] as usize];
        let mut best = p;
        let mut j = p + 1;
        while j < n && depth[order[j as usize] as usize] >= level {
            let a = order[j as usize];
            let b = order[best as usize];
            if depth[a as usize] == level && direction * ut_scalar_compare(&lines[a as usize], &lines[b as usize]) < 0 {
                best = j;
            }
            j += 1;
        }
        if best > p {
            let mut end = best + 1;
            while end < n && depth[order[end as usize] as usize] > level {
                end += 1;
            }
            let mut target = p;
            for k in best..end {
                let item = order[k as usize];
                let mut m = k;
                while m > target {
                    order[m as usize] = order[(m - 1) as usize];
                    m -= 1;
                }
                order[target as usize] = item;
                target += 1;
            }
        }
        if p > 0 {
            out.push_str("\\n");
        }
        out.push_str(&lines[order[p as usize] as usize]);
    }
    return out;
}`,
});
export const recordGroups = [visits, outline];
