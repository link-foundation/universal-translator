import { withText } from './strings.mjs';
// The page's simplified CSV syntax has no quoted fields. Escape text
// nodes in the output, keeping apostrophes and quotes as data.
const example = [
  'Character,Speech',
  'The multitude,The messiah! Show us the messiah!',
  "Brians mother,<angry>Now you listen here! He's not the messiah; he's a very naughty boy! Now go away!</angry>",
  'The multitude,Who are you?',
  "Brians mother,I'm his mother; that's who!",
  'The multitude,Behold his mother! Behold his mother!',
].join('\n');
const samples = [
  [example, 0],
  [example, 1],
  ['a,b,c\n1,,3\n&,<,>', 1],
  ['a&b,"☃",🐈', 0],
  ['head', 1],
  ['x,', 0],
];
const escapeCell = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function table(text, header) {
  return `<table>${text
    .split('\n')
    .map((line, i) => {
      const head = header && i === 0;
      const tag = head ? 'th' : 'td';
      const cells = line
        .split(',')
        .map((s) => `<${tag}>${escapeCell(s)}</${tag}>`)
        .join('');
      return head ? `<thead><tr>${cells}</tr></thead>` : `<tr>${cells}</tr>`;
    })
    .join('')}</table>`;
}
const csv = withText({
  pageid: 6183,
  revision: 417217,
  name: 'table',
  inputs: samples,
  expected: samples.map(([s, h]) => table(s, h)),
  javascript: `function table(text, header) {
  let out = "<table>";
  let begin = 0;
  let head = header;
  const n = ut_scalar_length(text);
  for (let i = 0; i <= n; i++) {
    if (i === begin) {
      if (head === 1) {
        out += "<thead><tr><th>";
      } else {
        out += "<tr><td>";
      }
    }
    if (i === n || ut_scalar_at(text, i) === "\\n") {
      if (head === 1) {
        out += "</th></tr></thead>";
        head = 0;
      } else {
        out += "</td></tr>";
      }
      begin = i + 1;
    } else {
      const c = ut_scalar_at(text, i);
      if (c === ",") {
        if (head === 1) {
          out += "</th><th>";
        } else {
          out += "</td><td>";
        }
      } else if (c === "&") {
        out += "&amp;";
      } else if (c === "<") {
        out += "&lt;";
      } else if (c === ">") {
        out += "&gt;";
      } else {
        out += c;
      }
    }
  }
  out += "</table>";
  return out;
}`,
  python: `def table(text, header):
    result = "<table>"
    opening = "<td>"
    closing = "</td>"
    if header == 1:
        result += "<thead>"
        opening = "<th>"
        closing = "</th>"
    result += "<tr>"
    result += opening
    row = 0
    size = ut_scalar_length(text)
    for i in range(size + 1):
        c = "\\n"
        if i < size:
            c = ut_scalar_at(text, i)
        if c == "\\n":
            result += closing
            result += "</tr>"
            if row == 0 and header == 1:
                result += "</thead>"
                opening = "<td>"
                closing = "</td>"
            row += 1
            if i < size:
                result += "<tr><td>"
        elif c == ",":
            result += closing
            result += opening
        elif c == "<":
            result += "&lt;"
        elif c == ">":
            result += "&gt;"
        elif c == "&":
            result += "&amp;"
        else:
            result += c
    result += "</table>"
    return result`,
  go: `func table(text string, header int) string {
    out := "<table>"
    line := 0
    size := ut_scalar_length(text)
    for start := 0; start <= size; start++ {
        if start == line {
            if header == 1 && line == 0 {
                out += "<thead><tr><th>"
            } else {
                out += "<tr><td>"
            }
        }
        if start == size || ut_scalar_at(text, start) == "\\n" {
            if header == 1 && line == 0 {
                out += "</th></tr></thead>"
            } else {
                out += "</td></tr>"
            }
            line = start + 1
        } else {
            c := ut_scalar_at(text, start)
            if c == "," {
                if header == 1 && line == 0 {
                    out += "</th><th>"
                } else {
                    out += "</td><td>"
                }
            } else if c == "<" {
                out += "&lt;"
            } else if c == ">" {
                out += "&gt;"
            } else if c == "&" {
                out += "&amp;"
            } else {
                out += c
            }
        }
    }
    out += "</table>"
    return out
}`,
  rust: `fn table(text: &str, header: i64) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    result.push_str("<table>");
    let mut row = 0;
    let mut start = 0;
    for i in 0..n + 1 {
        if i == start {
            if row == 0 && header == 1 {
                result.push_str("<thead><tr><th>");
            } else {
                result.push_str("<tr><td>");
            }
        }
        if i == n || ut_scalar_at(text, i) == "\\n" {
            if row == 0 && header == 1 {
                result.push_str("</th></tr></thead>");
            } else {
                result.push_str("</td></tr>");
            }
            row += 1;
            start = i + 1;
        } else {
            let c = ut_scalar_at(text, i);
            if c == "," {
                if row == 0 && header == 1 {
                    result.push_str("</th><th>");
                } else {
                    result.push_str("</td><td>");
                }
            } else if c == "&" {
                result.push_str("&amp;");
            } else if c == "<" {
                result.push_str("&lt;");
            } else if c == ">" {
                result.push_str("&gt;");
            } else {
                result.push_str(&c);
            }
        }
    }
    result.push_str("</table>");
    return result;
}`,
});

// Treat a terminal dollar sign as a field terminator. Modes 0, 1 and
// 2 align all columns left, center and right, respectively.
const paragraphs = [
  'Given$a$text$file$of$many$lines,$where$fields$within$a$line$',
  "are$delineated$by$a$single$'dollar'$character,$write$a$program",
  'that$aligns$each$column$of$fields$by$ensuring$that$words$in$each$',
  'column$are$separated$by$at$least$one$space.',
  'Further,$allow$for$each$word$in$a$column$to$be$either$left$',
  'justified,$right$justified,$or$center$justified$within$its$column.',
];
const rows = [paragraphs, ['abc$d$', 'e$$🐈$', 'x$longer$y'], []].flatMap((a) =>
  [0, 1, 2].map((mode) => [a, mode])
);
function aligned(lines, mode) {
  const fields = lines.map((s) => s.replace(/\$$/u, '').split('$'));
  return fields
    .map((row) =>
      row
        .map((s, i) => {
          const width = Math.max(
            ...fields.map((r) => [...(r[i] ?? '')].length)
          );
          const diff = width - [...s].length;
          const left = Math.floor((mode * diff) / 2);
          return ' '.repeat(left) + s + ' '.repeat(diff - left);
        })
        .join(' ')
    )
    .join('\n');
}
const columns = withText({
  pageid: 1450,
  revision: 420318,
  name: 'columns',
  textLists: true,
  inputs: rows,
  expected: rows.map(([lines, m]) => aligned(lines, m)),
  javascript: `function columns(lines, mode) {
  let cap = 1;
  for (let r = 0; r < lines.length; r++) {
    cap += ut_scalar_length(lines[r]);
  }
  const widths = new Array(cap).fill(0);
  let out = "";
  for (let phase = 0; phase < 2; phase++) {
    for (let i = 0; i < lines.length; i++) {
      const row = lines[i];
      const n = ut_scalar_length(row);
      let start = 0;
      let col = 0;
      if (phase === 1 && i > 0) {
        out += "\\n";
      }
      for (let pos = 0; pos <= n; pos++) {
        if ((pos === n && start < n) || (pos < n && ut_scalar_at(row, pos) === "$")) {
          const length = pos - start;
          if (length > widths[col]) {
            widths[col] = length;
          }
          if (phase === 1) {
            if (col > 0) {
              out += " ";
            }
            const padding = widths[col] - length;
            const left = Math.floor(padding * mode / 2);
            for (let j = 0; j < left; j++) {
              out += " ";
            }
            out += ut_scalar_slice(row, start, pos);
            for (let k = left; k < padding; k++) {
              out += " ";
            }
          }
          col++;
          start = pos + 1;
        }
      }
    }
  }
  return out;
}`,
  python: `def columns(lines, mode):
    max_width = 0
    for r in range(len(lines)):
        if ut_scalar_length(lines[r]) > max_width:
            max_width = ut_scalar_length(lines[r])
    widths = [0] * (max_width + 1)
    result = ""
    for phase in range(2):
        for i in range(len(lines)):
            line = lines[i]
            n = ut_scalar_length(line)
            if phase == 1 and i != 0:
                result += "\\n"
            start = 0
            col = 0
            while start < n:
                end = start
                while end < n and ut_scalar_at(line, end) != "$":
                    end += 1
                size = end - start
                if phase == 0:
                    if widths[col] < size:
                        widths[col] = size
                else:
                    if col > 0:
                        result += " "
                    blanks = widths[col] - size
                    before = mode * blanks // 2
                    for j in range(before):
                        result += " "
                    result += ut_scalar_slice(line, start, end)
                    for k in range(blanks - before):
                        result += " "
                start = end + 1
                col += 1
    return result`,
  go: `func columns(lines []string, mode int) string {
    capacity := 1
    for r := 0; r < len(lines); r++ {
        capacity += ut_scalar_length(lines[r])
    }
    sizes := make([]int, capacity)
    result := ""
    for phase := 0; phase < 2; phase++ {
        for i := 0; i < len(lines); i++ {
            if phase == 1 && i > 0 {
                result += "\\n"
            }
            text := lines[i]
            size := ut_scalar_length(text)
            col := 0
            start := 0
            for start < size {
                end := start
                for end < size && ut_scalar_at(text, end) != "$" {
                    end++
                }
                width := end - start
                if width > sizes[col] {
                    sizes[col] = width
                }
                if phase == 1 {
                    if col > 0 {
                        result += " "
                    }
                    gap := sizes[col] - width
                    left := mode * gap / 2
                    for j := 0; j < left; j++ {
                        result += " "
                    }
                    result += ut_scalar_slice(text, start, end)
                    for k := left; k < gap; k++ {
                        result += " "
                    }
                }
                col++
                start = end + 1
            }
        }
    }
    return result
}`,
  rust: `fn columns(lines: Vec<String>, mode: i64) -> String {
    let count = lines.len() as i64;
    let mut capacity = 1;
    for r in 0..count {
        let size = ut_scalar_length(&lines[r as usize]);
        if size >= capacity {
            capacity = size + 1;
        }
    }
    let mut widths = vec![0; capacity as usize];
    let mut output = String::new();
    for phase in 0..2 {
        for i in 0..count {
            let n = ut_scalar_length(&lines[i as usize]);
            let mut start = 0;
            let mut col = 0;
            if phase == 1 && i > 0 {
                output.push_str("\\n");
            }
            for end in 0..n + 1 {
                if start < n && (end == n || ut_scalar_at(&lines[i as usize], end) == "$") {
                    let len = end - start;
                    if phase == 0 {
                        if len > widths[col as usize] {
                            widths[col as usize] = len;
                        }
                    } else {
                        if col != 0 {
                            output.push_str(" ");
                        }
                        let extra = widths[col as usize] - len;
                        let before = mode * extra / 2;
                        for j in 0..before {
                            output.push_str(" ");
                        }
                        output.push_str(&ut_scalar_slice(&lines[i as usize], start, end));
                        for k in before..extra {
                            output.push_str(" ");
                        }
                    }
                    start = end + 1;
                    col += 1;
                }
            }
        }
    }
    return output;
}`,
});
export const tableText = [csv, columns];
