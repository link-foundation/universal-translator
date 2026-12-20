import { withText } from './strings.mjs';

const shapes = [
  [3, 1],
  [4, 9988],
  [7, 50],
];
const heading =
  '<table><thead><tr><th></th><th>X</th><th>Y</th><th>Z</th></tr></thead><tbody>';
const table = {
  pageid: 6763,
  revision: 419953,
  name: 'html_table',
  inputs: shapes,
  expected: shapes.map(
    ([n, first]) =>
      `${
        heading +
        Array.from(
          { length: n },
          (_, i) =>
            `<tr>${[i + 1, first + 3 * i, first + 3 * i + 1, first + 3 * i + 2]
              .map((v) => `<td>${v}</td>`)
              .join('')}</tr>`
        ).join('')
      }</tbody></table>`
  ),
  javascript: `function html_table(rows, first) {
  let html = "${heading}";
  let next = first;
  for (let i = 1; i <= rows; i++) {
    html = \`\${html}<tr><td>\${i}</td>\`;
    for (let j = 0; j < 3; j++) {
      html = \`\${html}<td>\${next}</td>\`;
      next++;
    }
    html += "</tr>";
  }
  return html + "</tbody></table>";
}`,
  python: `def html_table(n, first):
    result = "${heading}"
    for i in range(n):
        result += "<tr>"
        for j in range(4):
            value = i + 1
            if j > 0:
                value = first + i * 3 + j - 1
            result = f"{result}<td>{value}</td>"
        result += "</tr>"
    return result + "</tbody></table>"`,
  go: `func html_table(rows int, first int) string {
    out := "${heading}"
    for i := 0; i < rows; i++ {
        row := i + 1
        x := first + 3 * i
        y := x + 1
        z := x + 2
        out = fmt.Sprintf("%v<tr><td>%v</td><td>%v</td><td>%v</td><td>%v</td></tr>", out, row, x, y, z)
    }
    return out + "</tbody></table>"
}`,
  rust: `fn html_table(rows: i64, first: i64) -> String {
    let mut html = String::from("${heading}");
    for i in 0..rows {
        let row = i + 1;
        html = format!("{}<tr><td>{}</td>", html, row);
        let start = first + 3 * i;
        for value in start..start + 3 {
            html = format!("{}<td>{}</td>", html, value);
        }
        html.push_str("</tr>");
    }
    html.push_str("</tbody></table>");
    return html;
}`,
};

const methods = ['standard', 'modified', 'dense', 'ordinal', 'fractional'];
const competition = [
  [
    ['44', '42', '42', '41', '41', '41', '39'],
    ['Solomon', 'Jason', 'Errol', 'Garry', 'Bernard', 'Barry', 'Stephen'],
  ],
  [
    ['70', '70', '60', '60'],
    ['Ada', 'Bob', 'Cora', 'Dana'],
  ],
  [['5'], ['Zoe']],
];
// Each public method takes the same ordered lists of scores and names.
// Rank in half-units to retain exact values even for even-sized ties.
const ranks = {
  pageid: 10230,
  revision: 418377,
  name: methods,
  textLists: true,
  inputs: competition,
  expected: competition.flatMap(([scores, names]) =>
    methods.map((_, mode) =>
      scores
        .map((s, i) => {
          const start = scores.indexOf(s) + 1;
          const last = scores.lastIndexOf(s) + 1;
          const rank = [
            start,
            last,
            [...new Set(scores)].indexOf(s) + 1,
            i + 1,
            (start + last) / 2,
          ][mode];
          return `${names[i]} ${rank}`;
        })
        .join(', ')
    )
  ),
  javascript: `function leaderboard(scores, names, method) {
  let index = 0;
  let group = 0;
  let result = "";
  while (index < scores.length) {
    group++;
    let end = index + 1;
    while (end < scores.length && scores[end] === scores[index]) {
      end++;
    }
    for (let i = index; i < end; i++) {
      let twice = 2 * (index + 1);
      if (method === 1) {
        twice = 2 * end;
      } else if (method === 2) {
        twice = 2 * group;
      } else if (method === 3) {
        twice = 2 * (i + 1);
      } else if (method === 4) {
        twice = index + 1 + end;
      }
      if (i > 0) {
        result += ", ";
      }
      const rank = Math.floor(twice / 2);
      result = \`\${result}\${names[i]} \${rank}\`;
      if (twice % 2 !== 0) {
        result += ".5";
      }
    }
    index = end;
  }
  return result;
}

${methods
  .map(
    (name, i) => `function ${name}(scores, names) {
  return leaderboard(scores, names, ${i});
}`
  )
  .join('\n\n')}`,
  python: `def leaderboard(scores, names, mode):
    result = ""
    group = 0
    for i in range(len(scores)):
        first = i
        while first > 0 and scores[first - 1] == scores[i]:
            first -= 1
        if first == i:
            group += 1
        last = i
        while last + 1 < len(scores) and scores[last + 1] == scores[i]:
            last += 1
        rank = first + 1
        if mode == 1:
            rank = last + 1
        elif mode == 2:
            rank = group
        elif mode == 3:
            rank = i + 1
        elif mode == 4:
            rank = 1 + (first + last) // 2
        if i > 0:
            result += ", "
        who = names[i]
        result = f"{result}{who} {rank}"
        if mode == 4 and (first + last) % 2 != 0:
            result += ".5"
    return result

${methods
  .map(
    (name, i) => `def ${name}(scores, names):
    return leaderboard(scores, names, ${i})`
  )
  .join('\n\n')}`,
  go: `func leaderboard(scores []string, names []string, mode int) string {
    output := ""
    first := 0
    last := 0
    group := 0
    for i := 0; i < len(scores); i++ {
        if i == last {
            group++
            first = i + 1
            for last < len(scores) && scores[last] == scores[i] {
                last++
            }
        }
        rank := first
        if mode == 1 {
            rank = last
        } else if mode == 2 {
            rank = group
        } else if mode == 3 {
            rank = i + 1
        } else if mode == 4 {
            rank = (first + last) / 2
        }
        if i > 0 {
            output += ", "
        }
        who := names[i]
        output = fmt.Sprintf("%v%v %v", output, who, rank)
        if mode == 4 && (first + last) % 2 == 1 {
            output += ".5"
        }
    }
    return output
}

${methods
  .map(
    (name, i) => `func ${name}(scores []string, names []string) string {
    return leaderboard(scores, names, ${i})
}`
  )
  .join('\n\n')}`,
  rust: `fn leaderboard(scores: Vec<String>, names: Vec<String>, mode: i64) -> String {
    let n = scores.len() as i64;
    let mut group = 0;
    let mut begin = 0;
    let mut output = String::new();
    for i in 0..n {
        if i == 0 || scores[i as usize] != scores[(i - 1) as usize] {
            begin = i;
            group += 1;
        }
        let mut end = i + 1;
        while end < n && scores[end as usize] == scores[i as usize] {
            end += 1;
        }
        let mut rank = begin + 1;
        if mode == 1 {
            rank = end;
        } else if mode == 2 {
            rank = group;
        } else if mode == 3 {
            rank = i + 1;
        } else if mode == 4 {
            rank = (begin + 1 + end) / 2;
        }
        if i > 0 {
            output.push_str(", ");
        }
        output.push_str(&names[i as usize]);
        output = format!("{} {}", output, rank);
        if mode == 4 && (end - begin) % 2 == 0 {
            output.push_str(".5");
        }
    }
    return output;
}

${methods
  .map(
    (
      name,
      i
    ) => `fn ${name}(scores: Vec<String>, names: Vec<String>) -> String {
    return leaderboard(scores, names, ${i});
}`
  )
  .join('\n\n')}`,
};

const employees = [
  ['Tyler Bennett', 'E10297', 32000, 'D101'],
  ['John Rappl', 'E21437', 47000, 'D050'],
  ['George Woltman', 'E00127', 53500, 'D101'],
  ['Adam Smith', 'E63535', 18000, 'D202'],
  ['Claire Buckman', 'E39876', 27800, 'D202'],
  ['David McClellan', 'E04242', 41500, 'D101'],
  ['Rich Holcomb', 'E01234', 49500, 'D202'],
  ['Nathan Adams', 'E41298', 21900, 'D050'],
  ['Richard Potter', 'E43128', 15900, 'D101'],
  ['David Motsinger', 'E27002', 19250, 'D202'],
  ['Tim Sampair', 'E03033', 27000, 'D101'],
  ['Kim Arlich', 'E10001', 57000, 'D190'],
  ['Timothy Grove', 'E16398', 29900, 'D190'],
];
const amounts = [2, 1, 0, 9];
// Fixed-width salary strings permit lexical comparison for this table.
// Resolve ties by original input position and visit departments in
// order of first appearance.
const leaders = withText({
  pageid: 1535,
  revision: 417685,
  name: 'top_salaries',
  textLists: true,
  inputs: amounts.map((n) => [
    employees.map(([name, id]) => `${id} ${name}`),
    employees.map((e) => String(e[2])),
    employees.map((e) => e[3]),
    n,
  ]),
  expected: amounts.map((n) =>
    [...new Set(employees.map((e) => e[3]))]
      .flatMap((d) =>
        employees
          .filter((e) => e[3] === d)
          .sort((a, b) => b[2] - a[2])
          .slice(0, n)
          .map(([name, id, salary]) => [d, id, name, salary].join(' '))
      )
      .join('\n')
  ),
  javascript: `function top_salaries(names, salaries, groups, limit) {
  const size = names.length;
  const order = new Array(size).fill(0);
  let result = "";
  for (let i = 0; i < size; i++) {
    let count = 0;
    let first = 0;
    while (groups[first] !== groups[i]) {
      first++;
    }
    if (i === first) {
      for (let j = i; j < size; j++) {
        if (groups[j] === groups[i]) {
          let k = count;
          while (k > 0 && ut_scalar_compare(salaries[order[k - 1]], salaries[j]) < 0) {
            order[k] = order[k - 1];
            k--;
          }
          order[k] = j;
          count++;
        }
      }
      for (let p = 0; p < count && p < limit; p++) {
        if (result !== "") {
          result += "\\n";
        }
        const idx = order[p];
        result += groups[i] + " " + names[idx] + " " + salaries[idx];
      }
    }
  }
  return result;
}`,
  python: `def top_salaries(names, salaries, groups, limit):
    n = len(groups)
    used = [0] * n
    result = ""
    for i in range(n):
        first = True
        for j in range(i):
            if groups[i] == groups[j]:
                first = False
        if first:
            for rank in range(limit):
                best = -1
                for k in range(i, n):
                    if groups[k] == groups[i] and used[k] == 0:
                        if best < 0 or ut_scalar_compare(salaries[k], salaries[best]) > 0:
                            best = k
                if best >= 0:
                    used[best] = 1
                    if result != "":
                        result += "\\n"
                    result += groups[i] + " " + names[best] + " " + salaries[best]
    return result`,
  go: `func top_salaries(names []string, salaries []string, groups []string, limit int) string {
    n := len(names)
    ranks := make([]int, n)
    for i := 0; i < n; i++ {
        for j := 0; j < n; j++ {
            if groups[j] == groups[i] {
                cmp := ut_scalar_compare(salaries[j], salaries[i])
                if cmp > 0 || (cmp == 0 && j < i) {
                    ranks[i] += 1
                }
            }
        }
    }
    out := ""
    for g := 0; g < n; g++ {
        first := 0
        for groups[first] != groups[g] {
            first++
        }
        if first == g {
            for rank := 0; rank < limit; rank++ {
                for k := g; k < n; k++ {
                    if groups[g] == groups[k] && ranks[k] == rank {
                        if out != "" {
                            out += "\\n"
                        }
                        out += groups[g] + " " + names[k] + " " + salaries[k]
                    }
                }
            }
        }
    }
    return out
}`,
  rust: `fn top_salaries(names: Vec<String>, salaries: Vec<String>, groups: Vec<String>, limit: i64) -> String {
    let n = names.len() as i64;
    let mut result = String::new();
    let mut order = vec![0; n as usize];
    let mut used = vec![0; n as usize];
    for i in 0..n {
        if used[i as usize] == 0 {
            let mut size = 0;
            for j in i..n {
                if groups[j as usize] == groups[i as usize] {
                    order[size as usize] = j;
                    size += 1;
                    used[j as usize] = 1;
                }
            }
            for end in 0..size {
                let mut k = size - 1;
                while k > end {
                    let a = order[(k - 1) as usize];
                    let b = order[k as usize];
                    if ut_scalar_compare(&salaries[a as usize], &salaries[b as usize]) < 0 {
                        order[(k - 1) as usize] = b;
                        order[k as usize] = a;
                    }
                    k -= 1;
                }
                if end < limit {
                    let p = order[end as usize];
                    if result != "" {
                        result.push_str("\\n");
                    }
                    result.push_str(&groups[i as usize]);
                    result.push_str(" ");
                    result.push_str(&names[p as usize]);
                    result.push_str(" ");
                    result.push_str(&salaries[p as usize]);
                }
            }
        }
    }
    return result;
}`,
});
export const rankedTables = [table, ranks, leaders];
